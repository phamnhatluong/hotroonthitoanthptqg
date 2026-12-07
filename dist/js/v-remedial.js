/*
 * v-remedial.js — Phòng Luyện Khắc Phục 10x & Trung Tâm Hoàn Hảo Đề Thi (#/remedial & #/remedial/:weaknessId)
 *
 * Thực thi quy tắc "Perfection Recovery":
 * - Mỗi dạng bài (Question Archetype) làm sai trong Đề thi hợp lệ tạo ra một Lỗ hổng chờ khắc phục (Pending Weakness).
 * - Học sinh cần trả lời ĐÚNG 10 câu hỏi mới, không trùng lặp, có kiểm chứng tự động của đúng dạng đó để xóa lỗi
 *   và khôi phục Tỷ lệ Hoàn hảo Đề thi (Exam Perfection Rate) tiến tới 100%.
 * - Trả lời sai giữ nguyên mốc k/10 (không phạt lùi), reset chuỗi chính xác liên tiếp và mở ngay lời giải từng bước.
 */
(function () {
  'use strict';
  var h = App.h;

  function stepper10(progress, streak) {
    var wrap = h('div', { class: 'rm-stepper', role: 'group', 'aria-label': 'Tiến độ 10 câu đúng: ' + progress + '/10' });
    var track = h('div', { class: 'rm-dots' });
    for (var i = 1; i <= 10; i++) {
      var done = i <= progress;
      var cur = i === progress + 1 && progress < 10;
      var dot = h('span', {
        class: 'rm-dot' + (done ? ' is-done' : cur ? ' is-cur' : ''),
        'aria-hidden': 'true'
      }, done
        ? App.icon('check')
        : String(i));
      track.appendChild(dot);
    }
    var meta = h('div', { class: 'rm-step-meta' },
      h('span', { class: 'rm-count' }, h('b', null, progress + '/10'), ' câu đúng hợp lệ'),
      h('span', { class: 'tag ' + (streak >= 3 ? 'ok' : '') }, App.icon('trend'), 'Chuỗi đúng: ' + streak)
    );
    wrap.appendChild(track);
    wrap.appendChild(meta);
    return wrap;
  }

  function examRecoveryCard(ex, allPending) {
    var exWeak = allPending.filter(function (w) { return w.examKey === ex.examKey; });
    var pct = Math.round((ex.examPerfectionRate || 0) * 10) / 10;
    return h('article', { class: 'card rm-exam-card' + (ex.isPerfected ? ' is-perfect' : '') },
      h('div', { class: 'row sp' },
        h('div', { class: 'col', style: { gap: '4px' } },
          h('h3', { style: { margin: 0 } }, ex.examName),
          h('div', { class: 'small muted' },
            'Điểm cao nhất: ', h('b', null, String(ex.bestScore10).replace('.', ',') + '/10'),
            ' · Đúng gốc: ' + ex.initialCorrectCount + '/' + ex.gradableCount +
            (ex.recoveredCount ? ' · Đã khắc phục: +' + ex.recoveredCount + ' câu' : '')
          )
        ),
        ex.isPerfected
          ? h('span', { class: 'tag ok rm-perfect-pill' }, App.icon('star'), '100% Hoàn hảo')
          : h('span', { class: 'tag warn rm-perfect-pill' }, pct.toFixed(1) + '% Hoàn hảo')
      ),
      h('div', { class: 'bar rm-exam-bar ' + (ex.isPerfected ? '' : 'warn'), role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 },
        h('i', { style: { width: Math.min(100, pct) + '%' } })
      ),
      exWeak.length
        ? h('div', { class: 'rm-weak-list' }, exWeak.map(function (w) {
            return h('div', { class: 'rm-weak-item' },
              h('div', { class: 'col', style: { gap: '2px', minWidth: 0, flex: 1 } },
                h('b', null, w.archetypeTitle || w.archetypeId),
                h('div', { class: 'small muted' },
                  'Sai ' + w.missedQuestionCount + ' câu trong đề · Tiến độ khắc phục: ' + (w.correctProgress || 0) + '/10 câu'
                )
              ),
              h('a', { class: 'btn sm pri', href: '#/remedial/' + encodeURIComponent(w.weaknessId) },
                App.icon('target'),
                (w.correctProgress > 0 ? 'Tiếp tục (' + w.correctProgress + '/10)' : 'Khắc phục 10x')
              )
            );
          }))
        : h('div', { class: 'small rm-all-clear' }, App.icon('check'), ' Đề thi này không còn lỗ hổng nào chờ khắc phục.')
    );
  }

  // ---------- Trung tâm Khắc phục 10x (#/remedial) ----------
  App.route('/remedial', function () {
    return window.MTPlatform.getMySnapshot().then(function (snap) {
      var root = h('div', { class: 'stag rm-page' });
      var g = snap.grant;
      if (!App.state.user && App.authNoticeBanner) root.appendChild(App.authNoticeBanner('Bạn đang xem giao diện Phòng Luyện Khắc Phục 10x. Đăng nhập hoặc đăng ký để hệ thống ghi nhận lỗ hổng từ bài thi và rèn luyện.', '/remedial'));

      root.appendChild(h('div', { class: 'page-head' },
        h('div', null,
          h('h1', { style: { margin: 0 } }, 'Phòng Luyện Khắc Phục 10x'),
          h('p', { class: 'small muted', style: { margin: '4px 0 0' } },
            'Mỗi dạng bài sai trong đề thi cần giải đúng 10 câu mới để xóa lỗ hổng và đưa Tỷ lệ Hoàn hảo Đề thi lên 100%.'
          )
        ),
        h('div', { class: 'row' },
          h('a', { class: 'btn', href: '#/leaderboards' }, App.icon('trophy'), 'Bảng xếp hạng'),
          h('a', { class: 'btn pri', href: '#/exams' }, App.icon('file'), 'Làm đề thi thử')
        )
      ));

      // Thanh tổng quan Tỷ lệ Hoàn hảo Tài khoản & Đặc quyền kế tiếp
      var banner = h('section', { class: 'card rm-summary-banner', 'aria-label': 'Tổng quan độ hoàn hảo' },
        h('div', { class: 'rm-sum-grid' },
          h('div', { class: 'rm-metric-main' },
            h('div', { class: 'rm-rate-num' }, snap.accountPerfectionRate.toFixed(1) + '%'),
            h('div', { class: 'col', style: { gap: '4px' } },
              h('div', { class: 'row', style: { gap: '8px' } },
                h('span', { class: 'tag ok' }, 'Bậc ' + g.tier + ' · ' + g.tierName),
                g.simulated ? h('span', { class: 'tag warn' }, 'Đang giả lập ' + g.ratePct + '%') : null
              ),
              h('div', { class: 'small muted' },
                'Điểm Hoàn Hảo: ', h('b', null, snap.perfectionScore.toLocaleString('vi-VN')),
                ' · Đề 100%: ', h('b', null, snap.perfectedExamsCount + '/' + Math.max(snap.qualifyingExamsCompleted, snap.campaignBaseline)),
                ' · Đã xóa: ', h('b', null, snap.remedialDrillsCleared + ' lỗ hổng 10x')
              )
            )
          ),
          h('div', { class: 'rm-next-box' },
            g.nextTierMinPct !== null
              ? h('div', { class: 'col', style: { gap: '6px' } },
                  h('div', { class: 'row sp small' },
                    h('span', null, 'Mốc mở khóa kế tiếp: ', h('b', null, 'Bậc ' + g.nextTier + ' (' + g.nextTierMinPct + '%)')),
                    h('b', null, 'Còn ' + g.pctToNextTier.toFixed(1) + '%')
                  ),
                  h('div', { class: 'bar' }, h('i', { style: { width: g.bracketProgressPct + '%' } })),
                  h('div', { class: 'small muted' }, 'Mở khóa: ' + (window.MTStudyCore.TIERS[g.nextTier].summaryVi))
                )
              : h('div', { class: 'rm-legend-note' },
                  App.icon('crown'),
                  h('span', null, 'Bạn đã đạt 100% Huyền Thoại Tuyệt Đối! Hãy vào Cõi Tri Thức để dựng Đài Danh Vọng.')
                )
          )
        )
      );
      root.appendChild(banner);

      // Hàng đợi Lỗ hổng chờ khắc phục ưu tiên
      if (snap.pendingWeaknesses.length) {
        root.appendChild(h('h2', null, 'Lỗ hổng đang chờ khắc phục (' + snap.pendingWeaknesses.length + ')'));
        var qGrid = h('div', { class: 'grid g2' });
        snap.pendingWeaknesses.forEach(function (w) {
          var pct = Math.round(((w.correctProgress || 0) / 10) * 100);
          qGrid.appendChild(h('article', { class: 'card col lift rm-task-card' },
            h('div', { class: 'row sp' },
              h('span', { class: 'tag warn' }, 'Sai ' + w.missedQuestionCount + ' câu'),
              h('span', { class: 'small muted', style: { fontVariantNumeric: 'tabular-nums' } }, (w.correctProgress || 0) + '/10 câu đúng')
            ),
            h('h3', { style: { margin: '2px 0' } }, w.archetypeTitle || w.archetypeId),
            h('div', { class: 'small muted' }, 'Từ đề: ' + w.examName),
            h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': w.correctProgress || 0, 'aria-valuemin': 0, 'aria-valuemax': 10 },
              h('i', { style: { width: pct + '%' } })
            ),
            h('div', { class: 'row sp', style: { marginTop: 'auto', paddingTop: '6px' } },
              h('a', { class: 'btn sm', href: '#/lesson/' + encodeURIComponent(w.lessonCode) }, App.icon('book'), 'Xem lý thuyết'),
              h('a', { class: 'btn sm pri', href: '#/remedial/' + encodeURIComponent(w.weaknessId) },
                App.icon('play'),
                w.correctProgress > 0 ? 'Luyện tiếp (' + w.correctProgress + '/10)' : 'Bắt đầu 10 câu'
              )
            )
          ));
        });
        root.appendChild(qGrid);
      } else {
        root.appendChild(h('div', { class: 'card' },
          App.empty(
            'check',
            snap.qualifyingExamsCompleted > 0 ? 'Không còn lỗ hổng nào tồn đọng!' : 'Chưa có lỗ hổng nào cần khắc phục',
            snap.qualifyingExamsCompleted > 0
              ? 'Mọi đề thi hợp lệ bạn đã làm đều đạt 100% Hoàn hảo. Hãy chinh phục thêm đề mới để nâng bậc đặc quyền!'
              : 'Hãy hoàn thành một Đề thi hợp lệ (tối thiểu 10 câu). Mọi dạng bài bạn làm sai sẽ tự động xuất hiện tại đây để bạn rèn luyện gấp 10 lần.',
            h('div', { class: 'row', style: { justifyContent: 'center' } },
              h('a', { class: 'btn pri', href: '#/exams' }, App.icon('file'), 'Chọn đề thi thử'),
              h('a', { class: 'btn', href: '#/world' }, App.icon('cube'), 'Vào Trò chơi 3D')
            )
          )
        ));
      }

      if (snap.exams.length) {
        root.appendChild(h('h2', { style: { marginTop: '24px' } }, 'Trạng thái Hoàn hảo theo từng Đề thi'));
        var exWrap = h('div', { class: 'col', style: { gap: '12px' } });
        snap.exams.forEach(function (ex) {
          exWrap.appendChild(examRecoveryCard(ex, snap.pendingWeaknesses));
        });
        root.appendChild(exWrap);
      }

      return root;
    });
  });

  // ---------- Phiên Luyện Khắc Phục 10x Cụ thể (#/remedial/:id) ----------
  App.route('/remedial/:id', function (params) {
    var weaknessId = params.id;
    var P = window.MTPlatform;
    var curClient = P.getCurriculum();

    return P.getMySnapshot().then(function (snap) {
      var all = snap.pendingWeaknesses.concat(snap.clearedWeaknesses || []);
      var target = all.find(function (w) { return w.weaknessId === weaknessId; });

      if (!target) {
        return h('div', { class: 'card' },
          App.empty('search', 'Không tìm thấy bài khắc phục', 'Lỗ hổng này không tồn tại hoặc thuộc tài khoản khác.',
            h('a', { class: 'btn pri', href: '#/remedial' }, 'Về Phòng Khắc Phục 10x')
          )
        );
      }

      var root = h('div', { class: 'rm-drill-page' });
      var headBar = h('div', { class: 'page-head' },
        h('div', null,
          h('h1', { style: { margin: 0 } }, target.archetypeTitle || target.archetypeId),
          h('div', { class: 'small muted' }, 'Khắc phục lỗi từ đề: ' + target.examName + ' · Cần đủ 10 câu đúng hợp lệ')
        ),
        h('div', { class: 'row' },
          h('a', { class: 'btn sm', href: '#/lesson/' + encodeURIComponent(target.lessonCode) }, App.icon('book'), 'Ôn lý thuyết'),
          h('a', { class: 'btn sm', href: '#/remedial' }, App.icon('left'), 'Danh sách lỗ hổng')
        )
      );
      root.appendChild(headBar);

      var stepHost = h('div');
      var stage = h('div', { class: 'rm-stage' });
      root.appendChild(stepHost);
      root.appendChild(stage);

      var localSeen = (target.seenFingerprints || []).slice();
      var curProgress = target.correctProgress || 0;
      var curStreak = snap.currentAccuracyStreak || 0;

      function renderHeader() {
        App.clear(stepHost).appendChild(stepper10(curProgress, curStreak));
      }

      function renderVictory(transition) {
        renderHeader();
        var s = transition ? transition.snapshot : snap;
        var ex = transition && transition.examRecord;
        var g = s.grant;
        App.clear(stage).appendChild(h('section', { class: 'card col rm-victory' },
          h('div', { class: 'rm-vic-badge' }, App.icon('star')),
          h('h2', { style: { margin: 0 } }, 'Đã xóa sạch lỗ hổng 10/10!'),
          h('p', { style: { margin: '4px 0 8px' } },
            'Bạn đã giải đúng trọn vẹn 10 câu mới thuộc dạng "', h('b', null, target.archetypeTitle || target.archetypeId), '".'
          ),
          ex ? h('div', { class: 'rm-vic-stats' },
            h('span', { class: 'tag ' + (ex.isPerfected ? 'ok' : 'warn') },
              ex.examName + ': ' + ex.examPerfectionRate.toFixed(1) + '% Hoàn hảo'
            ),
            h('span', { class: 'tag ok' }, 'Tài khoản: ' + s.accountPerfectionRate.toFixed(1) + '% · Bậc ' + g.tier + ' (' + g.tierName + ')'),
            h('span', { class: 'tag' }, 'Điểm Hoàn Hảo: ' + s.perfectionScore.toLocaleString('vi-VN'))
          ) : null,
          transition && transition.tierUp
            ? h('div', { class: 'alert good' },
                App.icon('crown'), ' ',
                h('b', null, 'Thăng bậc Đặc quyền! '),
                'Bạn đã mở khóa Bậc ' + g.tier + ' (' + g.tierName + '): ' + g.summaryVi
              )
            : null,
          h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '10px' } },
            s.pendingWeaknesses.length
              ? h('a', { class: 'btn pri lg', href: '#/remedial/' + encodeURIComponent(s.pendingWeaknesses[0].weaknessId) },
                  App.icon('play'), 'Khắc phục lỗ hổng kế tiếp (' + s.pendingWeaknesses.length + ' còn lại)'
                )
              : h('a', { class: 'btn pri lg', href: '#/world' }, App.icon('cube'), 'Vào Trò chơi 3D'),
            h('a', { class: 'btn lg', href: '#/leaderboards' }, App.icon('trophy'), 'Xem Bảng xếp hạng'),
            h('a', { class: 'btn lg', href: '#/remedial' }, 'Về trung tâm')
          )
        ));
      }

      if (target.status === 'cleared' || curProgress >= 10) {
        renderVictory({ snapshot: snap, examRecord: snap.exams.find(function (e) { return e.examKey === target.examKey; }) });
        return root;
      }

      function loadNextQuestion() {
        renderHeader();
        App.clear(stage).appendChild(App.loading(2));
        curClient.nextRemedialQuestion(target.archetypeId, localSeen, curProgress).then(function (q) {
          localSeen.push(q.fingerprint);
          App.clear(stage);

          var qCard = h('div', { class: 'col', style: { gap: '12px' } });
          var blk = App.questionBlock(
            { position: curProgress + 1, points: 1, question: q, saved: null },
            { hints: true }
          );
          var submitBtn = h('button', {
            type: 'button',
            class: 'btn pri lg block',
            onclick: function () {
              var ans = blk.getAnswer();
              if (!ans) {
                App.toast('Hãy chọn hoặc nhập đáp án trước khi kiểm tra.', 'err');
                return;
              }
              App.btnBusy(submitBtn, function () {
                return curClient.checkRemedialAnswer(q, ans).then(function (graded) {
                  return P.engine.submitRemedialStep(P.currentLearner(), weaknessId, {
                    fingerprint: graded.fingerprint,
                    correct: graded.correct
                  }).then(function (transition) {
                    return { graded: graded, transition: transition };
                  });
                });
              }).then(function (pack) {
                var graded = pack.graded;
                var tr = pack.transition;
                curProgress = tr.weakness.correctProgress;
                curStreak = tr.snapshot.currentAccuracyStreak;
                renderHeader();

                if (tr.weakness.status === 'cleared') {
                  App.toast('Hoàn thành 10/10 câu đúng! Đã xóa lỗ hổng.', 'ok');
                  renderVictory(tr);
                  return;
                }

                App.clear(stage);
                var fb = h('div', { class: 'col', style: { gap: '12px' } });
                fb.appendChild(h('div', { class: 'alert ' + (graded.correct ? 'good' : 'bad'), role: 'status' },
                  graded.correct
                    ? h('span', null, h('b', null, 'Chính xác! '), 'Tiến độ tăng lên ' + curProgress + '/10 câu đúng.')
                    : h('span', null, h('b', null, 'Chưa chính xác. '), 'Mốc ' + curProgress + '/10 của bạn được giữ nguyên (chuỗi liên tiếp đặt lại về 0). Hãy đọc kỹ lời giải bên dưới trước khi làm câu mới!')
                ));

                var revBlock = App.questionBlock(
                  { position: curProgress + (graded.correct ? 0 : 1), question: q, saved: { answer: ans } },
                  {
                    readOnly: true,
                    result: { answer: ans, correct: graded.correct, score: graded.correct ? 1 : 0, reveal: graded.reveal },
                    onAsk: function (qq) { App.go('#/tutor?q=' + qq.id + '&action=zero'); }
                  }
                );
                var det = revBlock.el.querySelector('details');
                if (det && !graded.correct) det.open = true;
                fb.appendChild(revBlock.el);

                fb.appendChild(h('button', {
                  type: 'button',
                  class: 'btn pri lg block',
                  onclick: loadNextQuestion
                }, App.icon('right'), graded.correct ? 'Sang câu tiếp theo (' + (curProgress + 1) + '/10)' : 'Đã hiểu — Thử câu mới cùng dạng'));

                stage.appendChild(fb);
              }).catch(function (err) {
                App.toast(err.message || 'Không kiểm tra được đáp án', 'err');
              });
            }
          }, App.icon('check'), 'Kiểm tra đáp án (Câu mục tiêu ' + (curProgress + 1) + '/10)');

          qCard.appendChild(blk.el);
          qCard.appendChild(submitBtn);
          stage.appendChild(qCard);
        }).catch(function (err) {
          App.clear(stage).appendChild(App.errorBox(err, loadNextQuestion));
        });
      }

      loadNextQuestion();
      return root;
    });
  });

  // ---------- Thẻ Khắc Phục 10x nhúng trực tiếp vào đầu trang Kết Quả Bài Thi (#/result/:id) ----------
  window.MTRemedialUI = {
    examResultBanner: function (resultPayload) {
      var host = h('section', { class: 'card rm-result-panel', 'aria-live': 'polite' },
        h('div', { class: 'small muted' }, 'Đang tính toán Tỷ lệ Hoàn hảo Đề thi & Lỗ hổng 10x…')
      );
      window.MTPlatform.recordGradedExamResult(resultPayload).then(function (tr) {
        App.clear(host);
        if (!tr) return;
        if (!tr.qualifying) {
          host.appendChild(h('div', { class: 'row sp' },
            h('div', { class: 'col', style: { gap: '4px' } },
              h('b', null, 'Chưa đủ điều kiện tính Tỷ lệ Hoàn hảo'),
              h('div', { class: 'small muted' }, tr.reasonVi)
            ),
            h('a', { class: 'btn sm', href: '#/exams/new?template=thpt-2025' }, 'Tạo đề chuẩn 90 phút')
          ));
          return;
        }
        var ex = tr.examRecord;
        var snap = tr.snapshot;
        var g = snap.grant;
        var exWeak = snap.pendingWeaknesses.filter(function (w) { return w.examKey === ex.examKey; });

        host.appendChild(h('div', { class: 'row sp', style: { marginBottom: '10px' } },
          h('div', { class: 'col', style: { gap: '3px' } },
            h('h3', { style: { margin: 0 } }, 'Độ Hoàn Hảo Đề Thi: ' + ex.examPerfectionRate.toFixed(1) + '%'),
            h('div', { class: 'small muted' },
              'Tài khoản: ', h('b', null, snap.accountPerfectionRate.toFixed(1) + '%'),
              ' (Bậc ' + g.tier + ' · ' + g.tierName + ') · Điểm Hoàn Hảo: ',
              h('b', null, snap.perfectionScore.toLocaleString('vi-VN'))
            )
          ),
          ex.isPerfected
            ? h('span', { class: 'tag ok' }, App.icon('star'), 'Đề thi Hoàn hảo 100%')
            : h('a', { class: 'btn pri', href: '#/remedial/' + encodeURIComponent(exWeak[0].weaknessId) },
                App.icon('target'), 'Khắc phục 10x ngay (' + exWeak.length + ' dạng sai)')
        ));

        host.appendChild(h('div', { class: 'bar ' + (ex.isPerfected ? '' : 'warn'), style: { marginBottom: '12px' } },
          h('i', { style: { width: Math.min(100, ex.examPerfectionRate) + '%' } })
        ));

        if (exWeak.length) {
          var ul = h('div', { class: 'rm-weak-list' });
          exWeak.forEach(function (w) {
            ul.appendChild(h('div', { class: 'rm-weak-item' },
              h('div', { class: 'col', style: { gap: '2px', flex: 1 } },
                h('b', null, w.archetypeTitle || w.archetypeId),
                h('div', { class: 'small muted' }, 'Sai ' + w.missedQuestionCount + ' câu · Cần giải đúng 10 câu cùng dạng (' + (w.correctProgress || 0) + '/10)')
              ),
              h('a', { class: 'btn sm pri', href: '#/remedial/' + encodeURIComponent(w.weaknessId) }, 'Luyện 10x')
            ));
          });
          host.appendChild(ul);
        } else {
          host.appendChild(h('div', { class: 'small rm-all-clear' },
            App.icon('check'), ' Xuất sắc! Bạn đạt 100% độ hoàn hảo ở đề này. ',
            h('a', { href: '#/world' }, 'Mở Trò chơi 3D →')
          ));
        }
      }).catch(function (err) {
        App.clear(host).appendChild(h('div', { class: 'small muted' }, 'Không ghi nhận được tiến độ hoàn hảo: ' + err.message));
      });
      return host;
    }
  };
})();
