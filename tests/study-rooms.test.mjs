import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const StudyRoomCore = require('../js/mt-study-room-core.js');

// ---------------------------------------------------------------------------
// 1. Room Creation, 6-Char Invite Codes, Private Gate & Capacity Rules
// ---------------------------------------------------------------------------
{
  const code = StudyRoomCore.generateRoomCode();
  assert.equal(code.length, 6);
  assert.equal(StudyRoomCore.normalizeRoomCode(' k8p - 4m2 '), 'K8P4M2');

  const privRoom = StudyRoomCore.createStudyRoomDoc({
    title: 'Ôn thi Đạo hàm nâng cao',
    grade: 12,
    visibility: 'private',
    code: 'k8p4m2',
    hostUid: 'uid_host',
    hostName: 'Nhật Lương',
    maxMembers: 2,
  });
  assert.equal(privRoom.code, 'K8P4M2');
  assert.equal(privRoom.visibility, 'private');
  assert.equal(privRoom.maxMembers, 2);

  // Host can join without typing code
  assert.equal(StudyRoomCore.canJoinStudyRoom(privRoom, 'uid_host', '', []).ok, true);

  // Stranger without code or wrong code is blocked
  const deniedNoCode = StudyRoomCore.canJoinStudyRoom(privRoom, 'uid_guest', '', []);
  assert.equal(deniedNoCode.ok, false);
  assert.equal(deniedNoCode.code, 'CODE_REQUIRED');

  const deniedBadCode = StudyRoomCore.canJoinStudyRoom(privRoom, 'uid_guest', 'WRONG1', []);
  assert.equal(deniedBadCode.ok, false);

  // Stranger with matching code (case-insensitive) can join
  assert.equal(StudyRoomCore.canJoinStudyRoom(privRoom, 'uid_guest', 'k8p-4m2', []).ok, true);

  // Capacity check (2 active members -> 3rd newcomer rejected; stale member >95s pruned)
  const now = 1_000_000;
  const membersWithStale = [
    { uid: 'uid_host', name: 'Host', joinedAt: now - 5000, lastSeenAt: now - 1000 },
    { uid: 'uid_stale', name: 'Stale', joinedAt: now - 200000, lastSeenAt: now - 120000 },
  ];
  assert.equal(
    StudyRoomCore.canJoinStudyRoom(privRoom, 'uid_guest', 'K8P4M2', membersWithStale, now).ok,
    true,
    'Stale member must be pruned before capacity check'
  );

  const fullMembers = [
    { uid: 'uid_host', name: 'Host', joinedAt: now - 5000, lastSeenAt: now - 1000 },
    { uid: 'uid_guest1', name: 'Guest 1', joinedAt: now - 3000, lastSeenAt: now - 500 },
  ];
  const fullCheck = StudyRoomCore.canJoinStudyRoom(privRoom, 'uid_guest2', 'K8P4M2', fullMembers, now);
  assert.equal(fullCheck.ok, false);
  assert.equal(fullCheck.code, 'ROOM_FULL');
}

// ---------------------------------------------------------------------------
// 2. Full Two-Peer WebRTC Session, Screen-Share Track Swap & DataChannel Board
// ---------------------------------------------------------------------------
{
  function makeMockTrack(kind, label) {
    const listeners = {};
    return {
      id: `trk_${kind}_${Math.random().toString(36).slice(2, 7)}`,
      kind,
      label,
      enabled: true,
      contentHint: '',
      stopped: false,
      stop() {
        this.stopped = true;
      },
      addEventListener(ev, fn) {
        listeners[ev] = listeners[ev] || [];
        listeners[ev].push(fn);
      },
      emit(ev) {
        (listeners[ev] || []).forEach((fn) => fn());
      },
    };
  }

  function makeMockStream(tracks) {
    return {
      getTracks: () => tracks.slice(),
      getAudioTracks: () => tracks.filter((t) => t.kind === 'audio'),
      getVideoTracks: () => tracks.filter((t) => t.kind === 'video'),
      addTrack: (t) => tracks.push(t),
    };
  }

  // Paired in-memory RTCPeerConnection + RTCDataChannel harness
  const allPcs = [];
  class MockRTCPeerConnection {
    constructor() {
      this.signalingState = 'stable';
      this.connectionState = 'new';
      this.localDescription = null;
      this.remoteDescription = null;
      this.transceivers = [];
      this.iceAdded = [];
      this.onicecandidate = null;
      this.ontrack = null;
      this.ondatachannel = null;
      this.onnegotiationneeded = null;
      this._dc = null;
      this._remotePc = null;
      allPcs.push(this);
    }
    addTransceiver(kind) {
      const sender = {
        kind,
        track: null,
        replaceTrack: async (nextTrack) => {
          sender.track = nextTrack;
          if (this._remotePc && this._remotePc.ontrack && nextTrack) {
            this._remotePc.ontrack({ track: nextTrack, streams: [makeMockStream([nextTrack])] });
          }
        },
      };
      const tr = { kind, sender };
      this.transceivers.push(tr);
      return tr;
    }
    createDataChannel(label) {
      const ch = {
        label,
        readyState: 'open',
        onmessage: null,
        close() {
          this.readyState = 'closed';
        },
        send: (data) => {
          if (this._remotePc && this._remotePc._partnerDc && this._remotePc._partnerDc.onmessage) {
            this._remotePc._partnerDc.onmessage({ data });
          }
        },
      };
      this._dc = ch;
      return ch;
    }
    async createOffer() {
      return { type: 'offer', sdp: `sdp_offer_${allPcs.indexOf(this)}` };
    }
    async createAnswer() {
      return { type: 'answer', sdp: `sdp_answer_${allPcs.indexOf(this)}` };
    }
    async setLocalDescription(desc) {
      this.localDescription = desc;
      this.signalingState = desc.type === 'offer' ? 'have-local-offer' : 'stable';
      if (this.onicecandidate) {
        setTimeout(() => this.onicecandidate({ candidate: { candidate: 'cand_1' } }), 5);
      }
    }
    async setRemoteDescription(desc) {
      this.remoteDescription = desc;
      this.signalingState = desc.type === 'offer' ? 'have-remote-offer' : 'stable';
      const idx = Number(String(desc.sdp).split('_').pop());
      const other = allPcs[idx];
      if (other && other !== this) {
        this._remotePc = other;
        other._remotePc = this;
        if (other._dc && !this._partnerDc) {
          const mirrorDc = {
            label: other._dc.label,
            readyState: 'open',
            onmessage: null,
            close() {
              this.readyState = 'closed';
            },
            send: (data) => {
              if (other._dc && other._dc.onmessage) other._dc.onmessage({ data });
            },
          };
          this._partnerDc = mirrorDc;
          other._partnerDc = other._dc;
          if (this.ondatachannel) this.ondatachannel({ channel: mirrorDc });
        }
      }
    }
    async addIceCandidate(c) {
      this.iceAdded.push(c);
    }
    close() {
      this.connectionState = 'closed';
    }
  }

  const transport = StudyRoomCore.createLocalSignalingTransport({ storageKey: 'test_sr_mem_1' });
  const room = await transport.createRoom({
    title: 'Phòng giải Tích phân & Oxyz',
    grade: 12,
    visibility: 'public',
    hostUid: 'uid_an',
    hostName: 'Nguyễn An',
  });

  let screenTrackRef = null;
  const makeMediaDevices = (tag) => ({
    async getUserMedia(constraints) {
      const tracks = [];
      if (constraints.audio) tracks.push(makeMockTrack('audio', `mic_${tag}`));
      if (constraints.video) tracks.push(makeMockTrack('video', `cam_${tag}`));
      return makeMockStream(tracks);
    },
    async getDisplayMedia() {
      screenTrackRef = makeMockTrack('video', `screen_${tag}`);
      const sysAudio = makeMockTrack('audio', `sys_audio_${tag}`);
      return makeMockStream([screenTrackRef, sysAudio]);
    },
  });

  const remoteTracksReceivedByBinh = [];
  const liveStrokesReceivedByBinh = [];

  const sessionAn = StudyRoomCore.createRoomRtcSession({
    roomId: room.id,
    me: { uid: 'uid_an', name: 'Nguyễn An' },
    transport,
    RTCPeerConnection: MockRTCPeerConnection,
    mediaDevices: makeMediaDevices('an'),
  });

  const sessionBinh = StudyRoomCore.createRoomRtcSession({
    roomId: room.id,
    me: { uid: 'uid_binh', name: 'Trần Bình' },
    transport,
    RTCPeerConnection: MockRTCPeerConnection,
    mediaDevices: makeMediaDevices('binh'),
    onRemoteStream: (fromUid, stream) => {
      remoteTracksReceivedByBinh.push({ fromUid, tracks: stream.getTracks().map((t) => t.label) });
    },
    onLiveStroke: (st) => {
      liveStrokesReceivedByBinh.push(st);
    },
  });

  await sessionAn.start({ withMic: true, withCam: false });
  await sessionBinh.start({ withMic: true, withCam: false });

  // Allow async Offer/Answer/ICE handshake microtasks to settle
  await new Promise((r) => setTimeout(r, 40));

  assert.equal(sessionAn.getState().participants.length, 2);
  assert.equal(sessionBinh.getState().participants.length, 2);

  // An starts Computer Screen Sharing -> Binh immediately receives An's screen track + room marks `activeScreenUid`!
  await sessionAn.startScreenShare();
  assert.equal(sessionAn.getState().me.screenSharing, true);
  assert.equal(screenTrackRef.contentHint, 'detail', 'Screen share track must optimize contentHint for crisp math text');
  const updatedRoom = await transport.getRoom(room.id);
  assert.equal(updatedRoom.activeScreenUid, 'uid_an');
  assert.ok(
    remoteTracksReceivedByBinh.some((ev) => ev.fromUid === 'uid_an' && ev.tracks.includes('screen_an')),
    'Peer must receive shared computer screen video track immediately via replaceTrack'
  );

  // Simulate user clicking Chrome's native "Stop sharing" banner (`ended` event on screen track)
  screenTrackRef.emit('ended');
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(sessionAn.getState().me.screenSharing, false, 'Native browser stop-sharing bar must auto-reset screenSharing state');
  assert.equal((await transport.getRoom(room.id)).activeScreenUid, '');

  // Test real-time collaborative Math Whiteboard stroke over RTCDataChannel
  await sessionAn.addBoardStroke({
    tool: 'pen',
    color: '#2550D6',
    width: 3,
    points: [[0.1, 0.2], [0.4, 0.6], [0.8, 0.5]],
  });
  assert.equal(liveStrokesReceivedByBinh.length, 1, 'Peer must receive whiteboard stroke instantly over RTCDataChannel');
  assert.equal(liveStrokesReceivedByBinh[0].points.length, 3);

  await sessionBinh.leave(false);
  await sessionAn.leave(true);
  assert.equal((await transport.getRoom(room.id)).status, 'ended');
}

// ---------------------------------------------------------------------------
// 3. Firestore Rules Sanity & Balanced Brackets Check for `studyRooms`
// ---------------------------------------------------------------------------
{
  const rules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
  assert.ok(rules.includes('match /studyRooms/{roomId}'), 'firestore.rules must include studyRooms rules');
  assert.ok(rules.includes('match /participants/{pUid}'), 'firestore.rules must include studyRooms/participants');
  assert.ok(rules.includes('match /signals/{sigId}'), 'firestore.rules must include studyRooms/signals');
  assert.ok(rules.includes('match /board/{strokeId}'), 'firestore.rules must include studyRooms/board');

  const stripped = rules.replace(/\/\/.*$/gm, '').replace(/'(?:[^'\\]|\\.)*'/g, "''");
  for (const [o, c] of [['{', '}'], ['(', ')'], ['[', ']']]) {
    assert.equal(
      stripped.split(o).length - 1,
      stripped.split(c).length - 1,
      `Unbalanced ${o}${c} in firestore.rules`
    );
  }
}

console.log('ALL PASSED (Study Room Codes + Private Gate + WebRTC Mesh + Computer Screen Share + Live Whiteboard + Firestore Rules)');
