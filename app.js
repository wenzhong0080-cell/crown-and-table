(function () {
  const data = window.BOOK_DATA;
  if (!data) return;

  const state = {
    viewMode: "single", // "single" | "all" | "archive"
    currentChapter: 0,  // 0, 1, 2, or 3 (archive)
    theme: "parchment",
    fontSize: "md",
    zoomed: false,
  };

  // Populate Hero Metadata
  document.getElementById("bookTitle").textContent = data.bookTitle;
  document.getElementById("bookSubtitle").textContent = data.bookSubtitle;
  document.getElementById("bookBio").textContent = data.bookBio;
  document.getElementById("volNum").textContent = data.volume.num;
  document.getElementById("volYears").textContent = data.volume.years;
  document.getElementById("volTitle").textContent = data.volume.title;
  document.getElementById("volSummary").textContent = data.volume.summary;

  // Build Cast & Charts Quick-Jump Registry in exact order of appearance
  const castRegistry = [];
  data.chapters.forEach((ch, chIdx) => {
    ch.blocks.forEach((blk) => {
      if (blk.type === "media") {
        const m = blk.data;
        if (m.kind === "monarch" || m.kind === "chart") {
          castRegistry.push({
            id: m.id,
            kind: m.kind,
            chapterIdx: chIdx,
            name: m.kind === "monarch" ? m.name : m.title,
            sub: m.kind === "monarch" ? `${ch.code.split("·")[0].trim()}登场 · ${m.reign}` : `${ch.code.split("·")[0].trim()} · 世系大图`,
            img: m.img,
          });
        }
      }
    });
  });

  // Render Timeline Strip
  const tlContainer = document.getElementById("timelineNodes");
  data.timeline.forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tl-node";
    btn.innerHTML = `<span class="tl-year">${item.year}</span><span class="tl-event">${item.event}</span>`;
    btn.addEventListener("click", () => {
      switchChapter(item.chapter, true);
    });
    tlContainer.appendChild(btn);
  });

  // Render Left Chapter Nav & Mobile Tabs
  const chNav = document.getElementById("chapterNav");
  const mobileTabs = document.getElementById("mobileTabs");

  function buildNavButtons() {
    chNav.innerHTML = "";
    mobileTabs.innerHTML = "";

    const navItems = [
      ...data.chapters.map((ch, idx) => ({
        idx,
        code: ch.code,
        title: ch.shortTitle,
        years: ch.years,
      })),
      {
        idx: 3,
        code: "卷末典藏图鉴",
        title: "八位登场君主与双血脉总览",
        years: "1042 — 1154 史料全集",
      },
    ];

    navItems.forEach((item) => {
      const isActive =
        (state.viewMode === "single" && state.currentChapter === item.idx) ||
        (state.viewMode === "archive" && item.idx === 3);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ch-nav-btn" + (isActive ? " active" : "");
      btn.innerHTML = `
        <span class="ch-nav-code">${item.code}</span>
        <span class="ch-nav-title">${item.title}</span>
        <span class="ch-nav-years">${item.years}</span>
      `;
      btn.addEventListener("click", () => {
        if (item.idx === 3) {
          state.viewMode = "archive";
          state.currentChapter = 3;
          syncViewButtons();
          renderMain();
          scrollToReader();
        } else {
          if (state.viewMode === "all") {
            const el = document.getElementById(`chapter-sheet-${item.idx}`);
            if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
          } else {
            state.viewMode = "single";
            syncViewButtons();
            switchChapter(item.idx, true);
          }
        }
      });
      chNav.appendChild(btn);

      const mBtn = document.createElement("button");
      mBtn.type = "button";
      mBtn.className = "tool-btn" + (isActive ? " active" : "");
      mBtn.style.border = "1px solid var(--border-gold)";
      mBtn.style.borderRadius = "6px";
      mBtn.style.whiteSpace = "nowrap";
      mBtn.textContent = item.idx < 3 ? `第${item.idx + 1}小章` : "君主图鉴";
      mBtn.addEventListener("click", () => btn.click());
      mobileTabs.appendChild(mBtn);
    });
  }

  // Render Cast & Bloodline Quick-Jump List
  const castNav = document.getElementById("castNav");
  castRegistry.forEach((c) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cast-item";
    const thumb =
      c.kind === "monarch"
        ? `<img src="${c.img}" alt="${c.name}" class="cast-avatar" loading="eager" />`
        : `<span class="cast-chart-icon">❖</span>`;
    btn.innerHTML = `
      ${thumb}
      <span class="cast-meta">
        <span class="cast-name">${c.name}</span>
        <span class="cast-sub">${c.sub}</span>
      </span>
    `;
    btn.addEventListener("click", () => {
      jumpToMedia(c.chapterIdx, c.id);
    });
    castNav.appendChild(btn);
  });

  function renderMediaBlock(m) {
    if (m.kind === "monarch") {
      return `
        <figure class="inline-figure monarch-card" id="media-${m.id}">
          <div class="monarch-img-box" data-lb-src="${m.img}" data-lb-title="${m.name}（${m.reign}）" data-lb-cap="${m.source} —— ${m.verdict}">
            <img src="${m.img}" alt="${m.name}" loading="eager" />
            <span class="zoom-pill">点击放大</span>
          </div>
          <figcaption class="monarch-info">
            <div class="monarch-badge-row">
              <span class="monarch-order">${m.orderBadge}</span>
              <span class="monarch-reign">${m.reign}</span>
            </div>
            <h3 class="monarch-name">${m.name}</h3>
            <div class="monarch-en">${m.enName}</div>
            <p class="monarch-verdict">${m.verdict}</p>
            <div class="monarch-source">史料真迹：${m.source}</div>
          </figcaption>
        </figure>
      `;
    }

    const isArtifact = m.kind === "artifact";
    return `
      <figure class="inline-figure plate-card" id="media-${m.id}">
        <div class="plate-head">
          <div>
            <div class="plate-badge">${m.badge}</div>
            <div class="plate-title">${m.title}</div>
          </div>
          <button type="button" class="plate-zoom-btn" data-lb-src="${m.img}" data-lb-title="${m.title}" data-lb-cap="${m.caption}">
            全屏查看高清大图 ⤢
          </button>
        </div>
        <div class="plate-img-wrap ${isArtifact ? "artifact-bg" : ""}" data-lb-src="${m.img}" data-lb-title="${m.title}" data-lb-cap="${m.caption}">
          <img src="${m.img}" alt="${m.title}" loading="eager" />
        </div>
        <figcaption class="plate-caption">${m.caption}</figcaption>
      </figure>
    `;
  }

  function buildChapterHTML(ch, idx, includePager) {
    const bodyHTML = ch.blocks
      .map((blk) => {
        if (blk.type === "p") {
          return `<p class="prose-p">${blk.html}</p>`;
        }
        return renderMediaBlock(blk.data);
      })
      .join("");

    let pagerHTML = "";
    if (includePager) {
      const prev = idx > 0 ? data.chapters[idx - 1] : null;
      const next = idx < data.chapters.length - 1 ? data.chapters[idx + 1] : null;
      pagerHTML = `<div class="ch-pager">`;
      if (prev) {
        pagerHTML += `
          <button type="button" class="pager-btn prev" data-goto="${idx - 1}">
            <span class="pager-dir">← 上一小章（${prev.years}）</span>
            <span class="pager-name">${prev.shortTitle}</span>
          </button>
        `;
      }
      if (next) {
        pagerHTML += `
          <button type="button" class="pager-btn next" data-goto="${idx + 1}">
            <span class="pager-dir">下一小章（${next.years}） →</span>
            <span class="pager-name">${next.shortTitle}</span>
          </button>
        `;
      } else {
        pagerHTML += `
          <button type="button" class="pager-btn next" data-goto="3">
            <span class="pager-dir">第一大章收官 · 查看卷末典藏 →</span>
            <span class="pager-name">1042—1154 八位登场君主与双血脉总览</span>
          </button>
        `;
      }
      pagerHTML += `</div>`;
    }

    return `
      <article class="chapter-sheet" id="chapter-sheet-${idx}">
        <header class="ch-header">
          <div class="ch-eyebrow">
            <span>${ch.code}</span>
            <span>·</span>
            <span>${ch.years}</span>
          </div>
          <h2 class="ch-title">${ch.title}</h2>
          <div class="ch-lead">${ch.lead}</div>
        </header>
        <div class="ch-body">
          ${bodyHTML}
        </div>
        ${pagerHTML}
      </article>
    `;
  }

  function buildArchiveHTML() {
    return `
      <article class="chapter-sheet" id="chapter-sheet-archive">
        <header class="ch-header">
          <div class="ch-eyebrow">第一大章 · 卷末视觉档案馆</div>
          <h2 class="ch-title">1042—1154 登场君主全图鉴与双血脉谱系总览</h2>
          <div class="ch-lead">
            11至12世纪欧洲尚无油画，君主真容皆留存于亚麻刺绣（如《贝叶挂毯》）与修道院羊皮彩绘手抄本之中。本馆汇总第一大章全部八位核心君主/争位者一手史料画像，以及贯穿全卷的两张王室血脉世系图（点击任意图版均可全屏放大精读）。
          </div>
        </header>
        <div class="archive-grid">
          ${renderMediaBlock({
            kind: "chart",
            id: "archive-gallery",
            badge: "公有领域中世纪一手史料汇编",
            title: "英格兰历代君主史料画像图鉴（从“忏悔者”爱德华到亨利二世）",
            img: "assets/gallery_all.jpg",
            caption: "涵盖威塞克斯末代老王、1066选王哈罗德、诺曼王朝四王（及准女王玛蒂尔达）至金雀花开国君主亨利二世。",
          })}
          ${renderMediaBlock({
            kind: "chart",
            id: "archive-c1",
            badge: "血脉世系图谱 01 · 第一小章",
            title: "“忏悔者”爱德华与“征服者”威廉血缘辈分图",
            img: "assets/chart1_bloodline.png",
            caption: "揭示1066诺曼征服前夕的跨海表伯侄关系：威廉身上并无一滴老英格兰王室血统。",
          })}
          ${renderMediaBlock({
            kind: "chart",
            id: "archive-c3",
            badge: "血脉世系图谱 02 · 第三小章",
            title: "诺曼王朝三代夺位与两大千年血脉合流图（1066—1154）",
            img: "assets/chart3_bloodline.png",
            caption: "揭示亨利一世如何迎回阿尔弗雷德大帝血脉，以及十九年内战如何通过认干儿子条约和平过渡至金雀花王朝。",
          })}
        </div>
        <div class="ch-pager">
          <button type="button" class="pager-btn prev" data-goto="0">
            <span class="pager-dir">← 返回卷首重温</span>
            <span class="pager-name">第一小章：为什么英国不立幼主“挟天子”？</span>
          </button>
          <button type="button" class="pager-btn next" data-goto="2">
            <span class="pager-dir">← 返回上一章</span>
            <span class="pager-name">第三小章：欧洲何时死守一夫一妻与私生子禁令？</span>
          </button>
        </div>
      </article>
    `;
  }

  const container = document.getElementById("chaptersContainer");

  function renderMain() {
    buildNavButtons();
    if (state.viewMode === "archive") {
      container.innerHTML = buildArchiveHTML();
    } else if (state.viewMode === "all") {
      container.innerHTML =
        data.chapters.map((ch, idx) => buildChapterHTML(ch, idx, false)).join("") +
        buildArchiveHTML();
    } else {
      const ch = data.chapters[state.currentChapter] || data.chapters[0];
      container.innerHTML = buildChapterHTML(ch, state.currentChapter, true);
    }
    bindDynamicEvents();
  }

  function bindDynamicEvents() {
    container.querySelectorAll("[data-goto]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = parseInt(btn.getAttribute("data-goto"), 10);
        if (target === 3) {
          state.viewMode = "archive";
          state.currentChapter = 3;
          syncViewButtons();
          renderMain();
          scrollToReader();
        } else {
          state.viewMode = "single";
          syncViewButtons();
          switchChapter(target, true);
        }
      });
    });

    container.querySelectorAll("[data-lb-src]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        openLightbox(
          el.getAttribute("data-lb-src"),
          el.getAttribute("data-lb-title"),
          el.getAttribute("data-lb-cap")
        );
      });
    });
  }

  function scrollToReader() {
    const el = document.getElementById("readerStart");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function switchChapter(idx, doScroll) {
    state.currentChapter = idx;
    if (state.viewMode === "archive") state.viewMode = "single";
    syncViewButtons();
    renderMain();
    if (doScroll) scrollToReader();
  }

  function jumpToMedia(chapterIdx, mediaId) {
    if (state.viewMode !== "all") {
      state.viewMode = "single";
      state.currentChapter = chapterIdx;
      syncViewButtons();
      renderMain();
    }
    requestAnimationFrame(() => {
      const target = document.getElementById(`media-${mediaId}`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.classList.remove("flash-focus");
        void target.offsetWidth;
        target.classList.add("flash-focus");
        setTimeout(() => target.classList.remove("flash-focus"), 2200);
      }
    });
  }

  // Toolbar Controls
  const btnSingle = document.getElementById("btnViewSingle");
  const btnAll = document.getElementById("btnViewAll");

  function syncViewButtons() {
    btnSingle.classList.toggle("active", state.viewMode === "single" || state.viewMode === "archive");
    btnAll.classList.toggle("active", state.viewMode === "all");
  }

  btnSingle.addEventListener("click", () => {
    state.viewMode = "single";
    if (state.currentChapter > 2) state.currentChapter = 0;
    syncViewButtons();
    renderMain();
  });

  btnAll.addEventListener("click", () => {
    state.viewMode = "all";
    syncViewButtons();
    renderMain();
  });

  document.querySelectorAll("[data-size]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sz = btn.getAttribute("data-size");
      state.fontSize = sz;
      document.documentElement.setAttribute("data-fontsize", sz);
      document.querySelectorAll("[data-size]").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  const btnTheme = document.getElementById("btnTheme");
  const themeIcon = document.getElementById("themeIcon");
  const themeLabel = document.getElementById("themeLabel");
  btnTheme.addEventListener("click", () => {
    state.theme = state.theme === "parchment" ? "candle" : "parchment";
    document.documentElement.setAttribute("data-theme", state.theme);
    if (state.theme === "candle") {
      themeIcon.textContent = "☀";
      themeLabel.textContent = "羊皮日间";
    } else {
      themeIcon.textContent = "☾";
      themeLabel.textContent = "烛光夜读";
    }
  });

  // Hero cover click -> lightbox
  document.getElementById("heroCoverTrigger").addEventListener("click", () => {
    openLightbox("assets/cover.jpg", "《王冠与牌桌：英国千年史的底层追问》专栏封面", data.bookBio);
  });

  // Lightbox Logic
  const lb = document.getElementById("lightbox");
  const lbImg = document.getElementById("lightboxImg");
  const lbTitle = document.getElementById("lightboxTitle");
  const lbCap = document.getElementById("lightboxCaption");
  const lbStage = document.getElementById("lightboxStage");
  const btnZoom = document.getElementById("btnZoomToggle");

  function openLightbox(src, title, caption) {
    state.zoomed = false;
    lbStage.classList.remove("zoomed");
    btnZoom.textContent = "放大细节 +";
    lbImg.src = src;
    lbImg.alt = title || "";
    lbTitle.textContent = title || "";
    lbCap.textContent = caption || "";
    lb.classList.add("open");
    lb.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    lb.classList.remove("open");
    lb.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function toggleZoom() {
    state.zoomed = !state.zoomed;
    lbStage.classList.toggle("zoomed", state.zoomed);
    btnZoom.textContent = state.zoomed ? "还原尺寸 -" : "放大细节 +";
  }

  btnZoom.addEventListener("click", toggleZoom);
  lbImg.addEventListener("click", toggleZoom);
  document.getElementById("btnLightboxClose").addEventListener("click", closeLightbox);
  document.getElementById("lightboxBackdrop").addEventListener("click", closeLightbox);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && lb.classList.contains("open")) closeLightbox();
  });

  // Reading Progress Bar
  const progressBar = document.getElementById("readingProgress");
  window.addEventListener(
    "scroll",
    () => {
      const docH = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0;
      progressBar.style.width = pct.toFixed(1) + "%";
    },
    { passive: true }
  );

  // Initial Render
  renderMain();
})();
