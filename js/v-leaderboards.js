/*
 * v-leaderboards.js — Bảng Xếp Hạng Đa Chỉ Số 3 Tab (#/leaderboards, #/arena) & Lộ Trình 6 Bậc Đặc Quyền (#/roadmap)
 *
 * Kết hợp Lucian UX/UI:
 * - #416 Jelly-spring Segmented Tabs cho 3 bảng thi đua:
 *   (a) Bảng Hoàn Hảo (Perfection Rate & Perfection Score)
 *   (b) Bảng Chăm Chỉ (Tổng đề hợp lệ & Số bài Luyện 10x đã xóa)
 *   (c) Kỷ Lục Theo Đề (Điểm cao nhất, Thời gian nhanh nhất & Huy hiệu 100% Hoàn hảo lọc theo từng đề)
 * - #444 Milestone Stepper cho tiến trình 6 Bậc Đặc Quyền (0% -> 20% -> 40% -> 60% -> 80% -> 100%)
 * - Bộ nút Giả lập Tỷ lệ Hoàn hảo (QA/Preview: Thực tế | 10% | 30% | 50% | 70% | 90% | 100%)
 */
(function () {
  'use strict';
  var h = App.h;

  function tierPill(tier, name, hasAura) {
    return h('span', {
      class: 'lb-tier-pill t' + tier + (hasAura ? ' is-legend' : '')
    }, App.icon(tier === 5 ? 'star' : tier >= 4 ? 'crown' : tier >= 3 ? 'hammer' : tier >= 2 ? 'compass' : tier >= 1 ? 'leaf' : 'shield'),
    'Bậc ' + tier + ' · ' + name);
  }

  function rankCell(rank) {
    if (rank <= 3) {
      return h('span', { class: 'lb-medal m' + rank, 'aria-label': 'Hạng ' + rank },
        App.icon(rank === 1 ? 'crown' : 'trophy'),
        String(rank)
      );
    }
    return h('span', { class: 'lb-rank-num' }, '#' + rank);
  }

  function buildProgressionHeader(snap, onSimChange) {
    var g = snap.grant;
    var tiers = window.MTStudyCore.TIERS;

    var stepEl = window.LucianUI && LucianUI.milestoneStepper
      ? LucianUI.milestoneStepper(
          tiers.map(function (t) { return { label: t.minPct + '%', title: 'Bậc ' + t.tier + ': ' + t.name }; }),
          g.tier,
          function (idx) {
            var samplePcts = [10, 30, 50, 70, 90, 100];
            if (onSimChange) onSimChange(samplePcts[idx]);
          }
        )
      : null;

    var topWeak = snap.pendingWeaknesses && snap.pendingWeaknesses[0];
    var simCurrent = window.MTPlatform.gate.getSimulationOverride();
    var simValues = [
      ['real', 'Thực tế (' + snap.accountPerfectionRate.toFixed(1) + '%)', null],
      ['10', '10% (Bậc 0)', 10],
      ['30', '30% (Bậc 1)', 30],
      ['50', '50% (Bậc 2)', 50],
      ['70', '70% (Bậc 3)', 70],
      ['90', '90% (Bậc 4)', 90],
      ['100', '100% (Bậc 5)', 100]
    ];

    var simBar = h('div', { class: 'lb-sim-bar', role: 'group', 'aria-label': 'Xem trước mốc đặc quyền (QA Simulator)' },
      h('span', { class: 'small muted' }, 'Xem trước Bậc Đặc quyền:'),
      simValues.map(function (sv) {
        var active = (sv[2] === null && simCurrent === null) || (sv[2] !== null && simCurrent === sv[2]);
        return h('button', {
          type: 'button',
          class: 'chip' + (active ? ' on' : ''),
          'data-sim-pct': sv[0],
          onclick: function () {
            window.MTPlatform.simulatePerfectionRate(sv[2]);
            if (onSimChange) onSimChange(sv[2]);
          }
        }, sv[1]);
      })
    );

    return h('section', { class: 'card lb-prog-card' + (g.hasLegendAura ? ' is-legend-aura' : ''), 'aria-label': 'Tiến trình bậc đặc quyền 20%' },
      h('div', { class: 'lb-prog-top' },
        h('div', { class: 'col', style: { gap: '6px' } },
          h('div', { class: 'row', style: { gap: '8px' } },
            tierPill(g.tier, g.tierName, g.hasLegendAura),
            g.simulated ? h('span', { class: 'tag warn' }, 'Chế độ xem trước QA: ' + g.ratePct.toFixed(0) + '%') : null
          ),
          h('div', { class: 'lb-big-rate' },
            h('strong', null, g.ratePct.toFixed(1) + '%'),
            h('span', { class: 'muted' }, 'Tỷ lệ Hoàn hảo · ' + snap.perfectionScore.toLocaleString('vi-VN') + ' Điểm Hoàn Hảo')
          ),
          h('div', { class: 'small muted' }, g.summaryVi)
        ),
        h('div', { class: 'lb-cta-col' },
          g.nextTierMinPct !== null
            ? h('div', { class: 'lb-next-pill' },
                'Còn ', h('b', null, g.pctToNextTier.toFixed(1) + '%'), ' để mở ',
                h('b', null, 'Bậc ' + g.nextTier + ' (' + g.nextTierMinPct + '%)')
              )
            : h('div', { class: 'lb-next-pill ok' }, App.icon('star'), ' Đã mở khóa tối đa 100%'),
          h('div', { class: 'row', style: { gap: '8px' } },
            topWeak
              ? h('a', { class: 'btn sm pri', href: '#/remedial/' + encodeURIComponent(topWeak.weaknessId) },
                  App.icon('target'), 'Khắc phục 10x (' + (topWeak.correctProgress || 0) + '/10)')
              : h('a', { class: 'btn sm pri', href: '#/exams' }, App.icon('file'), 'Thi thử nâng bậc'),
            h('a', { class: 'btn sm', href: '#/world' }, App.icon('cube'), g.sandboxUnlocked ? 'Vào Cõi Tri Thức 3D' : 'Xem Sảnh Tập Sự 3D')
          )
        )
      ),
      h('div', { class: 'bar lb-bracket-bar', role: 'progressbar', 'aria-valuenow': g.ratePct, 'aria-valuemin': 0, 'aria-valuemax': 100 },
        h('i', { style: { width: Math.min(100, g.ratePct) + '%' } })
      ),
      stepEl,
      simBar
    );
  }

  function renderLeaderboardPage(params, query) {
    var P = window.MTPlatform;
    var activeTab = (query && query.tab) || (query && query.b === 'attempts' ? 'activity' : query && query.b === 'records' ? 'exam_highscore' : 'perfection');
    if (['perfection', 'activity', 'exam_highscore'].indexOf(activeTab) < 0) activeTab = 'perfection';
    var selectedExamKey = (query && query.exam) || '';
    var schoolFilter = (query && query.school) || '';

    var root = h('div', { class: 'stag lb-page' });
    var headerHost = h('div');
    var controlsHost = h('div', { class: 'card lb-controls' });
    var tableHost = h('div', { class: 'lb-table-host' });

    root.appendChild(h('div', { class: 'page-head' },
      h('div', null,
        h('h1', { style: { margin: 0 } }, 'Bảng Xếp Hạng Thi Đua'),
        h('p', { class: 'small muted', style: { margin: '4px 0 0' } },
          'Thi đua công bằng trên 3 thước đo: Tỷ lệ Hoàn hảo, Nỗ lực Khắc phục 10x và Kỷ lục từng Đề thi.'
        )
      ),
      h('div', { class: 'row' },
        h('a', { class: 'btn', href: '#/roadmap' }, App.icon('compass'), 'Lộ trình 6 bậc'),
        h('a', { class: 'btn pri', href: '#/remedial' }, App.icon('target'), 'Phòng Luyện 10x')
      )
    ));
    root.appendChild(headerHost);
    root.appendChild(controlsHost);
    root.appendChild(tableHost);

    var segItems = [
      ['perfection', 'Tỷ lệ & Điểm Hoàn Hảo'],
      ['activity', 'Chăm Chỉ & Khắc Phục 10x'],
      ['exam_highscore', 'Kỷ Lục Theo Từng Đề']
    ];

    function refreshAll() {
      return Promise.all([
        P.getMySnapshot(),
        P.leaderboards.queryBoard({
          tab: activeTab,
          examKey: selectedExamKey,
          school: schoolFilter,
          viewerId: P.currentLearner().uid
        })
      ]).then(function (res) {
        var snap = res[0];
        var board = res[1];
        selectedExamKey = board.activeExamKey || selectedExamKey;

        App.clear(headerHost).appendChild(buildProgressionHeader(snap, function () {
          refreshAll();
        }));

        // Controls bar: Lucian #416 Segmented Tabs + Exam filter (when Tab C)
        App.clear(controlsHost);
        var segEl = window.LucianUI && LucianUI.seg
          ? LucianUI.seg(segItems, activeTab, function (nextTab) {
              activeTab = nextTab;
              refreshTableOnly();
            }, 'Chế độ bảng xếp hạng')
          : h('div', { class: 'row' }, segItems.map(function (it) {
              return h('button', {
                type: 'button',
                class: 'btn sm ' + (it[0] === activeTab ? 'pri' : ''),
                onclick: function () { activeTab = it[0]; refreshAll(); }
              }, it[1]);
            }));

        var filterSlot = h('div', { class: 'lb-filter-slot' });
        controlsHost.appendChild(h('div', { class: 'lb-ctrl-row' }, segEl, filterSlot));
        paintBoard(board, snap, filterSlot);
      });
    }

    function refreshTableOnly() {
      tableHost.setAttribute('aria-busy', 'true');
      return Promise.all([
        P.getMySnapshot(),
        P.leaderboards.queryBoard({
          tab: activeTab,
          examKey: selectedExamKey,
          school: schoolFilter,
          viewerId: P.currentLearner().uid
        })
      ]).then(function (res) {
        tableHost.removeAttribute('aria-busy');
        var filterSlot = controlsHost.querySelector('.lb-filter-slot');
        paintBoard(res[1], res[0], filterSlot);
      });
    }

    function paintBoard(board, snap, filterSlot) {
      if (filterSlot) {
        App.clear(filterSlot);
        if (activeTab === 'exam_highscore') {
          var sel = h('select', {
            'aria-label': 'Chọn đề thi để xem kỷ lục',
            onchange: function () {
              selectedExamKey = this.value;
              refreshTableOnly();
            }
          });
          if (!board.availableExams.length) {
            sel.appendChild(h('option', { value: '' }, 'Chưa có đề thi hợp lệ nào'));
          } else {
            board.availableExams.forEach(function (ex) {
              sel.appendChild(h('option', {
                value: ex.examKey,
                selected: ex.examKey === board.activeExamKey || null
              }, ex.examName));
            });
          }
          filterSlot.appendChild(sel);
        }
      }

      App.clear(tableHost);
      if (!board.rows.length) {
        tableHost.appendChild(h('div', { class: 'card' },
          App.empty(
            'trophy',
            'Chưa có thành tích ở bảng này',
            'Hoàn thành một Đề thi hợp lệ và xóa lỗi bằng Phòng Luyện 10x để ghi danh đầu tiên!',
            h('a', { class: 'btn pri', href: '#/exams' }, App.icon('file'), 'Làm đề thi ngay')
          )
        ));
        return;
      }

      var hasSamples = board.rows.some(function (r) { return r.isSample; });
      if (hasSamples) {
        tableHost.appendChild(h('div', { class: 'small muted lb-honesty-note' },
          App.icon('shield'),
          ' Chế độ ngoại tuyến: các dòng gắn nhãn [Mẫu ngoại tuyến] là mốc tham chiếu chuẩn để bạn đối chiếu tiến độ cá nhân.'
        ));
      }

      var meUid = P.currentLearner().uid;
      var tbl = h('table', { class: 't lb-table' });
      var cols = activeTab === 'perfection'
        ? ['Hạng', 'Học sinh', 'Bậc Đặc quyền', 'Tỷ lệ Hoàn hảo', 'Điểm Hoàn Hảo', 'Đề 100%']
        : activeTab === 'activity'
          ? ['Hạng', 'Học sinh', 'Bậc Đặc quyền', 'Đề đã hoàn thành', 'Lỗ hổng 10x đã xóa', 'Chuỗi đúng kỷ lục']
          : ['Hạng', 'Học sinh', 'Điểm cao nhất', 'Thời gian nhanh nhất', 'Độ hoàn hảo đề', 'Trạng thái'];

      tbl.appendChild(h('thead', null, h('tr', null, cols.map(function (c) { return h('th', null, c); }))));
      var tbody = h('tbody');

      board.rows.forEach(function (r) {
        var isMe = r.uid === meUid;
        var who = h('div', { class: 'lb-who' },
          h('span', { class: 'avatar sm' + (r.hasLegendAura ? ' lb-ava-legend' : '') }, String(r.name || '?').trim().charAt(0).toUpperCase()),
          h('div', { class: 'col', style: { gap: '1px', minWidth: 0 } },
            h('div', { class: 'row', style: { gap: '6px' } },
              h('b', null, r.name),
              isMe ? h('span', { class: 'tag ok' }, 'Bạn') : null
            ),
            (r.className || r.school)
              ? h('div', { class: 'small muted' }, [r.className ? 'Lớp ' + r.className : '', r.school || ''].filter(Boolean).join(' · '))
              : null
          )
        );

        var trEl;
        if (activeTab === 'perfection') {
          trEl = h('tr', { class: (isMe ? 'is-me ' : '') + (r.hasLegendAura ? 'is-legend-row' : '') },
            h('td', null, rankCell(r.rank)),
            h('td', null, who),
            h('td', null, tierPill(r.tier, r.tierName, r.hasLegendAura)),
            h('td', { class: 'lb-num' }, h('b', null, r.accountPerfectionRate.toFixed(1) + '%')),
            h('td', { class: 'lb-num' }, r.perfectionScore.toLocaleString('vi-VN')),
            h('td', { class: 'lb-num' }, r.perfectedExamsCount + '/' + r.qualifyingExamsCompleted)
          );
        } else if (activeTab === 'activity') {
          trEl = h('tr', { class: isMe ? 'is-me' : '' },
            h('td', null, rankCell(r.rank)),
            h('td', null, who),
            h('td', null, tierPill(r.tier, r.tierName, r.hasLegendAura)),
            h('td', { class: 'lb-num' }, h('b', null, String(r.qualifyingExamsCompleted)), ' đề'),
            h('td', { class: 'lb-num' }, h('span', { class: 'tag ok' }, r.remedialDrillsCleared + ' lần 10x')),
            h('td', { class: 'lb-num' }, r.bestAccuracyStreak + ' câu liên tiếp')
          );
        } else {
          trEl = h('tr', { class: isMe ? 'is-me' : '' },
            h('td', null, rankCell(r.rank)),
            h('td', null, who),
            h('td', { class: 'lb-num' }, h('b', null, String(r.bestScore10).replace('.', ',') + ' / 10')),
            h('td', { class: 'lb-num' }, App.mmss(r.fastestDurationSec || 0)),
            h('td', { class: 'lb-num' }, r.examPerfectionRate.toFixed(1) + '%'),
            h('td', null, r.isPerfected
              ? h('span', { class: 'tag ok' }, App.icon('star'), '100% Hoàn hảo')
              : h('span', { class: 'tag warn' }, 'Đang khắc phục'))
          );
        }
        tbody.appendChild(trEl);
      });

      tbl.appendChild(tbody);
      tableHost.appendChild(h('div', { class: 'card tbl-wrap lb-card-wrap' }, tbl));
    }

    return refreshAll().then(function () { return root; });
  }

  // ---------- Lộ Trình 6 Bậc Đặc Quyền & Cổng Phóng Thế Giới 3D (#/roadmap) ----------
  function renderRoadmapPage() {
    var P = window.MTPlatform;
    return P.getMySnapshot().then(function (snap) {
      var g = snap.grant;
      var root = h('div', { class: 'stag rm-roadmap-page' });

      root.appendChild(h('div', { class: 'page-head' },
        h('div', null,
          h('h1', { style: { margin: 0 } }, 'Lộ Trình Đặc Quyền & Cõi Tri Thức 3D'),
          h('p', { class: 'small muted', style: { margin: '4px 0 0' } },
            'Mỗi cột mốc 20% Tỷ lệ Hoàn hảo mở khóa quyền năng xây dựng, khám phá và cốt truyện mới trong thế giới mở Voxel.'
          )
        ),
        h('div', { class: 'row' },
          h('a', { class: 'btn', href: '#/remedial' }, App.icon('target'), 'Khắc phục 10x (' + snap.pendingWeaknesses.length + ')'),
          h('a', { class: 'btn pri', href: '#/world' }, App.icon('cube'), g.sandboxUnlocked ? 'Phóng vào Cõi Tri Thức 3D' : 'Xem Sảnh Tập Sự 3D')
        )
      ));

      root.appendChild(buildProgressionHeader(snap, function () { App.render(); }));

      var tierGrid = h('div', { class: 'grid g2 rm-tier-grid' });
      window.MTStudyCore.TIERS.forEach(function (t) {
        var unlocked = g.tier >= t.tier;
        var isCurrent = g.tier === t.tier;
        tierGrid.appendChild(h('article', {
          class: 'card col rm-tier-card' + (unlocked ? ' is-unlocked' : ' is-locked') + (isCurrent ? ' is-current' : '')
        },
          h('div', { class: 'row sp' },
            tierPill(t.tier, t.name, t.tier === 5 && unlocked),
            h('span', { class: 'tag ' + (unlocked ? 'ok' : '') },
              t.tier === 5 ? '100%' : (t.minPct + '% – ' + Math.floor(t.maxPct) + '%'))
          ),
          h('p', { class: 'small', style: { margin: '4px 0' } }, t.summaryVi),
          h('ul', { class: 'rm-perk-ul' }, t.perksVi.map(function (pk) {
            return h('li', null, App.icon(unlocked ? 'check' : 'clock'), h('span', null, pk));
          })),
          h('div', { class: 'row sp', style: { marginTop: 'auto', paddingTop: '8px' } },
            unlocked
              ? h('span', { class: 'small', style: { color: 'var(--good)', fontWeight: 700 } }, isCurrent ? 'Đang kích hoạt' : 'Đã mở khóa')
              : h('span', { class: 'small muted' }, 'Cần thêm ' + Math.max(0.1, Math.round((t.minPct - g.ratePct) * 10) / 10).toFixed(1) + '%'),
            unlocked
              ? h('a', { class: 'btn sm pri', href: '#/world' }, App.icon('play'), 'Trải nghiệm trong 3D')
              : h('a', {
                  class: 'btn sm',
                  href: snap.pendingWeaknesses[0] ? '#/remedial/' + encodeURIComponent(snap.pendingWeaknesses[0].weaknessId) : '#/exams'
                }, App.icon('target'), snap.pendingWeaknesses[0] ? 'Luyện 10x để mở' : 'Thi thử để mở')
          )
        ));
      });
      root.appendChild(tierGrid);
      return root;
    });
  }

  App.route('/leaderboards', renderLeaderboardPage, { auth: true });
  App.route('/arena', renderLeaderboardPage, { auth: true });
  App.route('/roadmap', renderRoadmapPage, { auth: true });
})();
