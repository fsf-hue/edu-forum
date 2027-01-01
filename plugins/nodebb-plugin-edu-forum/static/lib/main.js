'use strict';

/* global $, window, document, ajaxify, config, app */

(function () {
	let katexLoading = null;

	function ensureKatexLoaded() {
		if (window.katex && window.renderMathInElement) {
			return Promise.resolve();
		}
		if (katexLoading) {
			return katexLoading;
		}

		katexLoading = new Promise((resolve) => {
			const base = `${config.relative_path || ''}/assets/plugins/nodebb-plugin-edu-forum/katex`;

			if (!document.querySelector('link[data-edu-katex]')) {
				const link = document.createElement('link');
				link.rel = 'stylesheet';
				link.href = `${base}/katex.min.css`;
				link.setAttribute('data-edu-katex', '1');
				document.head.appendChild(link);
			}

			function loadScript(src) {
				return new Promise((res, rej) => {
					const s = document.createElement('script');
					s.src = src;
					s.async = true;
					s.onload = res;
					s.onerror = rej;
					document.head.appendChild(s);
				});
			}

			loadScript(`${base}/katex.min.js`)
				.then(() => loadScript(`${base}/contrib/auto-render.min.js`))
				.then(() => resolve())
				.catch((err) => {
					console.warn('[edu-forum] KaTeX load failed:', err);
					resolve();
				});
		});

		return katexLoading;
	}

	function renderLatexInElements(elements) {
		if (!elements || !elements.length) return;
		ensureKatexLoaded().then(() => {
			if (typeof window.renderMathInElement !== 'function') return;
			elements.forEach((el) => {
				if (!el) return;
				try {
					window.renderMathInElement(el, {
						delimiters: [
							{ left: '$$', right: '$$', display: true },
							{ left: '\\[', right: '\\]', display: true },
							{ left: '$', right: '$', display: false },
							{ left: '\\(', right: '\\)', display: false },
						],
						throwOnError: false,
						ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code'],
					});
					el.querySelectorAll('.katex, .katex-display').forEach((k) => {
						k.setAttribute('dir', 'ltr');
					});
				} catch (e) {
					console.warn('[edu-forum] KaTeX render error:', e);
				}
			});
		});
	}

	function enhancePosts() {
		if (!ajaxify.data || !Array.isArray(ajaxify.data.posts)) return;

		const postMap = new Map();
		ajaxify.data.posts.forEach((p) => {
			if (p && p.pid) {
				postMap.set(String(p.pid), p);
			}
		});

		const contentEls = [];
		const canAccept = Boolean(ajaxify.data.canAcceptAnswer);

		document.querySelectorAll('[component="post"]').forEach((postEl) => {
			const pid = postEl.getAttribute('data-pid');
			const postData = postMap.get(String(pid));
			if (!postData) return;

			postEl.classList.toggle('edu-post-teacher', Boolean(postData.isTeacher));
			postEl.classList.toggle('edu-post-accepted', Boolean(postData.isAcceptedAnswer));

			const contentEl = postEl.querySelector('[component="post/content"]');
			if (contentEl) {
				contentEls.push(contentEl);
			}

			// Render role & accepted badges at top of post content
			let badgeBar = postEl.querySelector('.edu-post-badges');
			if (!badgeBar && contentEl && contentEl.parentElement) {
				badgeBar = document.createElement('div');
				badgeBar.className = 'edu-post-badges';
				contentEl.parentElement.insertBefore(badgeBar, contentEl);
			}

			if (badgeBar) {
				const parts = [];
				if (postData.isAcceptedAnswer) {
					parts.push('<span class="edu-badge edu-badge-accepted"><i class="fa fa-check-circle"></i> پاسخ تاییدشده</span>');
				}
				if (postData.isTeacher) {
					parts.push('<span class="edu-badge edu-badge-teacher"><i class="fa fa-chalkboard-user"></i> پاسخ استاد</span>');
				} else if (postData.isStudent) {
					parts.push('<span class="edu-badge edu-badge-student"><i class="fa fa-user-graduate"></i> دانش‌آموز</span>');
				}

				if (canAccept && !postData.isMainPost) {
					const activeClass = postData.isAcceptedAnswer ? 'btn-success' : 'btn-outline-success';
					const label = postData.isAcceptedAnswer ? 'لغو تایید پاسخ' : 'تایید به عنوان پاسخ برتر';
					parts.push(
						`<button type="button" class="btn btn-sm ${activeClass} edu-accept-btn ms-auto" data-edu-accept="${pid}" data-tid="${postData.tid}">
							<i class="fa fa-check"></i> ${label}
						</button>`
					);
				}
				badgeBar.innerHTML = parts.join('');
				badgeBar.style.display = parts.length ? 'flex' : 'none';
			}
		});

		renderLatexInElements(contentEls);
	}

	function enhanceTopicLists() {
		if (!ajaxify.data) return;

		const mathTargets = [];
		const mainTitleEl = document.querySelector('[component="topic/title"]');
		if (mainTitleEl) {
			mathTargets.push(mainTitleEl);
			if (ajaxify.data.template && ajaxify.data.template.topic && !mainTitleEl.querySelector('.edu-badge-solved, .edu-badge-unsolved')) {
				const badge = document.createElement('span');
				if (ajaxify.data.isSolved) {
					badge.className = 'edu-badge-solved';
					badge.innerHTML = '<i class="fa fa-check-circle"></i> حل شده';
					mainTitleEl.prepend(badge);
				} else if (String(ajaxify.data.cid) !== '5') {
					badge.className = 'edu-badge-unsolved';
					badge.innerHTML = '<i class="fa fa-clock"></i> حل نشده';
					mainTitleEl.prepend(badge);
				}
			}
		}

		if (Array.isArray(ajaxify.data.topics)) {
			const topicListEl = document.querySelector('[component="category"]');
			if (topicListEl && !document.querySelector('.edu-topic-filter-bar')) {
				const bar = document.createElement('div');
				bar.className = 'edu-topic-filter-bar d-flex align-items-center gap-2 mb-3';
				bar.innerHTML = `
					<span class="text-muted small">فیلتر وضعیت:</span>
					<button type="button" class="btn btn-sm btn-primary edu-filter-btn active" data-edu-filter="all">همه تاپیک‌ها</button>
					<button type="button" class="btn btn-sm btn-outline-warning edu-filter-btn" data-edu-filter="unsolved">
						<i class="fa fa-clock"></i> فقط حل‌نشده‌ها
					</button>
				`;
				topicListEl.parentElement.insertBefore(bar, topicListEl);
			}

			const topicMap = new Map();
			ajaxify.data.topics.forEach((t) => {
				if (t && t.tid) topicMap.set(String(t.tid), t);
			});
			document.querySelectorAll('[component="category/topic"]').forEach((row) => {
				const tid = row.getAttribute('data-tid');
				const tData = topicMap.get(String(tid));
				if (tData) {
					row.setAttribute('data-edu-solved', tData.isSolved ? '1' : (String(tData.cid) === '5' ? 'guide' : '0'));
				}
				const titleLink = row.querySelector('[component="topic/header"] a');
				if (titleLink) {
					mathTargets.push(titleLink);
					if (tData && !titleLink.parentElement.querySelector('.edu-badge-solved, .edu-badge-unsolved')) {
						const badge = document.createElement('span');
						if (tData.isSolved) {
							badge.className = 'edu-badge-solved';
							badge.innerHTML = '<i class="fa fa-check-circle"></i> حل شده';
							titleLink.parentElement.prepend(badge);
						} else if (String(tData.cid) !== '5') {
							badge.className = 'edu-badge-unsolved';
							badge.innerHTML = '<i class="fa fa-clock"></i> حل نشده';
							titleLink.parentElement.prepend(badge);
						}
					}
				}
			});
		}

		renderLatexInElements(mathTargets);
	}

	$(document).on('click', '.edu-filter-btn', function () {
		const btn = $(this);
		const mode = btn.attr('data-edu-filter');
		$('.edu-filter-btn').removeClass('active btn-primary btn-warning').addClass(function () {
			return $(this).attr('data-edu-filter') === 'unsolved' ? 'btn-outline-warning' : 'btn-outline-primary';
		});
		if (mode === 'unsolved') {
			btn.removeClass('btn-outline-warning').addClass('active btn-warning');
			document.querySelectorAll('[component="category/topic"]').forEach((row) => {
				row.style.display = row.getAttribute('data-edu-solved') === '0' ? '' : 'none';
			});
		} else {
			btn.removeClass('btn-outline-primary').addClass('active btn-primary');
			document.querySelectorAll('[component="category/topic"]').forEach((row) => {
				row.style.display = '';
			});
		}
	});

	$(document).on('click', '[data-edu-accept]', function () {
		const btn = $(this);
		const pid = btn.attr('data-edu-accept');
		const tid = btn.attr('data-tid');

		btn.prop('disabled', true);
		$.ajax({
			url: `${config.relative_path || ''}/api/edu-forum/accept`,
			method: 'POST',
			headers: {
				'x-csrf-token': config.csrf_token,
			},
			data: { tid, pid },
		})
			.done((res) => {
				if (Array.isArray(ajaxify.data.posts)) {
					ajaxify.data.posts.forEach((p) => {
						if (p) {
							p.isAcceptedAnswer = Boolean(res.acceptedPid && String(p.pid) === String(res.acceptedPid));
						}
					});
				}
				ajaxify.data.acceptedPid = res.acceptedPid;
				ajaxify.data.isSolved = Boolean(res.isSolved);
				enhancePosts();
				if (app && app.alertSuccess) {
					app.alertSuccess(res.isSolved ? 'پاسخ به عنوان پاسخ برتر تایید شد.' : 'تایید پاسخ لغو شد.');
				}
			})
			.fail((xhr) => {
				const msg = (xhr.responseJSON && xhr.responseJSON.error) || 'خطا در ثبت پاسخ برتر';
				if (app && app.alertError) {
					app.alertError(msg);
				}
			})
			.always(() => {
				btn.prop('disabled', false);
			});
	});

	$(window).on('action:ajaxify.end', () => {
		enhancePosts();
		enhanceTopicLists();
	});

	$(window).on('action:posts.loaded action:posts.edited', () => {
		enhancePosts();
	});

	$(window).on('action:composer.preview', () => {
		const previews = Array.from(document.querySelectorAll('.composer .preview'));
		renderLatexInElements(previews);
	});
})();
