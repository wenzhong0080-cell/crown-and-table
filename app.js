(function () {
  const data = window.BOOK_DATA;
  if (!data) return;

  const STORAGE_KEY = "crown_and_table_reader_v2";
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
  } catch (_) {}

  const maxChapterIdx = data.chapters.length - 1;
  const initCh =
    typeof saved.currentChapter === "number" && saved.currentChapter >= 0 && saved.currentChapter <= maxChapterIdx
      ? saved.currentChapter
      : 0;

  const state = {
    viewMode: saved.viewMode === "all" || saved.viewMode === "archive" ? saved.viewMode : "single",
    currentChapter: initCh,
    activeActId: null,
    theme: saved.theme === "candle" ? "candle" : "parchment",
    fontSize: ["sm", "md", "lg"].includes(saved.fontSize) ? saved.fontSize : "md",
    zoomed: false,
  };

  function persistState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          viewMode: state.viewMode,
          currentChapter: state.currentChapter,
          theme: state.theme,
          fontSize: state.fontSize,
        })
      );
    } catch (_) {}
  }

  // Apply saved theme & fontSize upfront
  document.documentElement.setAttribute("data-theme", state.theme);
  document.documentElement.setAttribute("data-fontsize", state.fontSize);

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
        if (!m.hideFromCast && (m.kind === "monarch" || m.kind === "chart" || m.kind === "map")) {
          const chTag = ch.shortCode || ch.code.split("·")[0].trim();
          const subLabel =
            m.kind === "monarch"
              ? `${chTag}登场 · ${m.reign}`
              : m.kind === "map"
                ? `${chTag} · 战役地图`
                : `${chTag} · 世系大图`;
          castRegistry.push({
            id: m.id,
            kind: m.kind,
            chapterIdx: chIdx,
            name: m.kind === "monarch" ? m.name : m.title,
            sub: subLabel,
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

  // Render Left Chapter Nav (grouped by Volume), Nested Act Sub-Nav & Mobile Tabs
  const chNav = document.getElementById("chapterNav");
  const mobileTabs = document.getElementById("mobileTabs");
  const actRibbon = document.getElementById("actRibbon");
  const actRibbonInner = document.getElementById("actRibbonInner");

  function buildNavButtons() {
    chNav.innerHTML = "";
    mobileTabs.innerHTML = "";

    let lastVolId = null;

    data.chapters.forEach((ch, idx) => {
      if (ch.volGroup && ch.volGroup !== lastVolId) {
        lastVolId = ch.volGroup;
        const hdr = document.createElement("div");
        hdr.className = "vol-group-header";
        hdr.innerHTML = `<span>${ch.volGroup}</span><span>${ch.volYears || ""}</span>`;
        chNav.appendChild(hdr);
      }

      const isActive = state.viewMode === "single" && state.currentChapter === idx;
      const newBadge = ch.isNew ? `<span class="new-badge">新更</span>` : "";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ch-nav-btn" + (isActive ? " active" : "");
      btn.innerHTML = `
        <span class="ch-nav-code">${ch.code}${newBadge}</span>
        <span class="ch-nav-title">${ch.shortTitle}</span>
        <span class="ch-nav-years">${ch.years}</span>
      `;
      btn.addEventListener("click", () => {
        if (state.viewMode === "all") {
          const el = document.getElementById(`chapter-sheet-${idx}`);
          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          state.viewMode = "single";
          syncViewButtons();
          switchChapter(idx, true);
        }
      });
      chNav.appendChild(btn);

      if (ch.acts && ch.acts.length && (isActive || state.viewMode === "all")) {
        const subWrap = document.createElement("div");
        subWrap.className = "ch-sub-acts";
        ch.acts.forEach((act) => {
          const sBtn = document.createElement("button");
          sBtn.type = "button";
          sBtn.className = "ch-sub-act-btn" + (state.activeActId === act.id ? " active" : "");
          sBtn.setAttribute("data-sidebar-act", act.id);
          sBtn.innerHTML = `
            <span class="ch-sub-act-left">
              <span class="ch-sub-act-num">${act.num}</span>
              <span class="ch-sub-act-title">${act.title}</span>
            </span>
            <span class="ch-sub-act-mins">${act.mins}分</span>
          `;
          sBtn.addEventListener("click", () => jumpToAct(idx, act.id));
          subWrap.appendChild(sBtn);
        });
        chNav.appendChild(subWrap);
      }

      const mBtn = document.createElement("button");
      mBtn.type = "button";
      mBtn.className = "mobile-tab-btn" + (isActive ? " active" : "");
      mBtn.textContent = ch.mobileLabel || `第${idx + 1}篇`;
      mBtn.addEventListener("click", () => btn.click());
      mobileTabs.appendChild(mBtn);
    });

    // Archive Item at bottom of nav
    const archHdr = document.createElement("div");
    archHdr.className = "vol-group-header";
    archHdr.innerHTML = `<span>典藏档案馆</span><span>史料图版</span>`;
    chNav.appendChild(archHdr);

    const archActive = state.viewMode === "archive";
    const archBtn = document.createElement("button");
    archBtn.type = "button";
    archBtn.className = "ch-nav-btn" + (archActive ? " active" : "");
    archBtn.innerHTML = `
      <span class="ch-nav-code">全书典藏图鉴</span>
      <span class="ch-nav-title">君主、血脉与历史地图总览</span>
      <span class="ch-nav-years">1042 — 1199 史料与地图全集</span>
    `;
    archBtn.addEventListener("click", () => {
      state.viewMode = "archive";
      persistState();
      syncViewButtons();
      renderMain();
      scrollToReader();
    });
    chNav.appendChild(archBtn);

    const mArchBtn = document.createElement("button");
    mArchBtn.type = "button";
    mArchBtn.className = "mobile-tab-btn" + (archActive ? " active" : "");
    mArchBtn.textContent = "君主图鉴";
    mArchBtn.addEventListener("click", () => archBtn.click());
    mobileTabs.appendChild(mArchBtn);
  }

  function renderActRibbon() {
    if (state.viewMode === "archive") {
      actRibbon.hidden = true;
      return;
    }
    actRibbonInner.innerHTML = "";

    if (state.viewMode === "single") {
      const ch = data.chapters[state.currentChapter] || data.chapters[0];
      const acts = ch.acts || [];
      if (!acts.length) {
        actRibbon.hidden = true;
        return;
      }
      const CN_NUMS = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
      const actCountWord = CN_NUMS[acts.length] || String(acts.length);
      actRibbon.hidden = false;
      const tag = document.createElement("span");
      tag.className = "act-ribbon-tag";
      tag.textContent = `${ch.mobileLabel || "第" + ch.index + "篇"} · ${actCountWord}幕跳读`;
      actRibbonInner.appendChild(tag);

      acts.forEach((act) => {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = "act-pill" + (state.activeActId === act.id ? " active" : "");
        pill.setAttribute("data-ribbon-act", act.id);
        pill.innerHTML = `<span class="act-pill-num">${act.num}</span><span>${act.title}</span>`;
        pill.addEventListener("click", () => jumpToAct(state.currentChapter, act.id));
        actRibbonInner.appendChild(pill);
      });
    } else {
      actRibbon.hidden = false;
      const totalActs = data.chapters.reduce((acc, c) => acc + (c.acts ? c.acts.length : 0), 0);
      const tag = document.createElement("span");
      tag.className = "act-ribbon-tag";
      tag.textContent = `全书${totalActs}幕速跳`;
      actRibbonInner.appendChild(tag);

      data.chapters.forEach((ch, cIdx) => {
        (ch.acts || []).forEach((act) => {
          const pill = document.createElement("button");
          pill.type = "button";
          pill.className = "act-pill" + (state.activeActId === act.id ? " active" : "");
          pill.setAttribute("data-ribbon-act", act.id);
          pill.innerHTML = `<span class="act-pill-num">${cIdx + 1}-${act.num}</span><span>${act.title}</span>`;
          pill.addEventListener("click", () => jumpToAct(cIdx, act.id));
          actRibbonInner.appendChild(pill);
        });
      });
    }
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
        : c.kind === "map"
          ? `<span class="cast-chart-icon">◈</span>`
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

  function renderSceneBlock(s) {
    if (s.isOpening) {
      return `
        <div class="scene-break opening" id="act-${s.id}" data-act-anchor="${s.id}">
          <div>
            <span class="scene-ornament">${s.label} · ${s.num}</span>
            <h3 class="scene-title">${s.title}</h3>
          </div>
          <div class="scene-sub">本幕约 ${s.chars.toLocaleString()} 字 · 阅读约 ${s.mins} 分钟</div>
        </div>
      `;
    }
    return `
      <div class="scene-break" id="act-${s.id}" data-act-anchor="${s.id}">
        <div class="scene-ornament">${s.label} · ${s.num}</div>
        <h3 class="scene-title">${s.title}</h3>
        <div class="scene-sub">本幕约 ${s.chars.toLocaleString()} 字 · 阅读约 ${s.mins} 分钟</div>
      </div>
    `;
  }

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

  function buildActTocHTML(ch, chIdx) {
    const acts = ch.acts || [];
    if (!acts.length) return "";
    const CN_NUMS = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
    const actCountWord = CN_NUMS[acts.length] || String(acts.length);
    const totalWan = (ch.totalChars / 10000).toFixed(2).replace(/0$/, "");
    const cards = acts
      .map(
        (act) => `
        <button type="button" class="ch-act-card-btn" data-jump-ch="${chIdx}" data-jump-act="${act.id}">
          <span class="ch-act-card-main">
            <span class="ch-act-badge">${act.num}</span>
            <span class="ch-act-name">${act.title}</span>
          </span>
          <span class="ch-act-time">约${act.mins}分</span>
        </button>
      `
      )
      .join("");

    return `
      <div class="ch-act-toc" aria-label="本章分幕导览">
        <div class="ch-act-toc-head">
          <span class="ch-act-toc-label">❖ 本章折子戏 · 共分${actCountWord}幕（点击任一幕直达）</span>
          <span class="ch-act-toc-meta">全文约 ${totalWan} 万字 · 每幕 3～6 分钟，随时换气续读</span>
        </div>
        <div class="ch-act-toc-grid">
          ${cards}
        </div>
      </div>
    `;
  }

  function renderFootnotesHTML(ch, chIdx) {
    const notes = ch.footnotes || [];
    if (!notes.length) return "";
    const items = notes
      .map(
        (fn) => `
        <li class="ch-fn-item" id="fn-item-${chIdx}-${fn.num}">
          <span class="ch-fn-num">[${fn.num}]</span>
          <div class="ch-fn-content">
            <span class="ch-fn-label">${fn.label}：</span><span class="ch-fn-text">${fn.html}</span>
          </div>
        </li>
      `
      )
      .join("");
    return `
      <section class="ch-footnotes" id="ch-footnotes-${chIdx}" aria-label="本篇史料原话注">
        <div class="ch-fn-head">
          <span class="ch-fn-title">❖ 本篇史料原话注</span>
          <span class="ch-fn-hint">点按正文角标可就地浮览，此处汇总全篇英文 / 拉丁文原话与出处</span>
        </div>
        <ol class="ch-fn-list">
          ${items}
        </ol>
      </section>
    `;
  }

  function buildChapterHTML(ch, idx, includePager) {
    const bodyHTML = ch.blocks
      .map((blk) => {
        if (blk.type === "p") {
          return `<p class="prose-p">${blk.html}</p>`;
        }
        if (blk.type === "scene") {
          return renderSceneBlock(blk.data);
        }
        return renderMediaBlock(blk.data);
      })
      .join("");

    const footnotesHTML = renderFootnotesHTML(ch, idx);

    let pagerHTML = "";
    if (includePager) {
      const prev = idx > 0 ? data.chapters[idx - 1] : null;
      const next = idx < data.chapters.length - 1 ? data.chapters[idx + 1] : null;
      pagerHTML = `<div class="ch-pager">`;
      if (prev) {
        pagerHTML += `
          <button type="button" class="pager-btn prev" data-goto="${idx - 1}">
            <span class="pager-dir">← 上一篇（${prev.years}）</span>
            <span class="pager-name">${prev.shortTitle}</span>
          </button>
        `;
      }
      if (next) {
        pagerHTML += `
          <button type="button" class="pager-btn next" data-goto="${idx + 1}">
            <span class="pager-dir">下一篇（${next.years}） →</span>
            <span class="pager-name">${next.shortTitle}</span>
          </button>
        `;
      } else {
        pagerHTML += `
          <button type="button" class="pager-btn next" data-goto="archive">
            <span class="pager-dir">查看全书视觉档案馆 →</span>
            <span class="pager-name">1042—1199 登场君主、骑士群星与双血脉总览</span>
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
          ${buildActTocHTML(ch, idx)}
        </header>
        <div class="ch-body">
          ${bodyHTML}
        </div>
        ${footnotesHTML}
        ${pagerHTML}
      </article>
    `;
  }

  function buildArchiveHTML() {
    const lastIdx = data.chapters.length - 1;
    const lastCh = data.chapters[lastIdx];
    return `
      <article class="chapter-sheet" id="chapter-sheet-archive">
        <header class="ch-header">
          <div class="ch-eyebrow">全书 · 视觉档案馆（1042—1199）</div>
          <h2 class="ch-title">登场君主、时代群星与双血脉谱系总览</h2>
          <div class="ch-lead">
            11至12世纪欧洲尚无油画，君主与骑士真容皆留存于亚麻刺绣（《贝叶挂毯》）、修道院彩绘手抄本与教堂石雕卧像之中。本馆汇总前两卷全部核心史料真迹图版、血脉世系图与高精度战役路线图（点击任意图版均可全屏放大精读）。
          </div>
        </header>
        <div class="archive-grid">
          ${renderMediaBlock({
            kind: "chart",
            id: "archive-gallery",
            badge: "第一大章 · 公有领域中世纪一手史料汇编",
            title: "英格兰历代君主史料画像图鉴（从“忏悔者”爱德华到亨利二世）",
            img: "assets/gallery_all.jpg",
            caption: "涵盖威塞克斯末代老王、1066选王哈罗德、诺曼王朝四王（及准女王玛蒂尔达）至金雀花开国君主亨利二世。",
          })}
          ${renderMediaBlock({
            kind: "artifact",
            id: "archive-becket",
            badge: "第二大章 · 13世纪金箔手抄本真迹",
            title: "1170年坎特伯雷大教堂贝克特遇刺图（《卡罗诗篇》）",
            img: "assets/ev_becket.jpg",
            caption: "沃尔特斯艺术博物馆藏13世纪彩绘手抄本：四名骑士劈向贝克特，右侧伸臂挡剑受伤的正是亲历遇刺惨案、事后以拉丁文追记亨利二世怒言的修道士爱德华·格里姆。",
          })}
          ${renderMediaBlock({
            kind: "artifact",
            id: "archive-marshal",
            badge: "第二大章 · 伦敦圣殿教堂13世纪骑士真迹",
            title: "“欧洲史上最伟大骑士”威廉·马歇尔锁子甲石雕卧像",
            img: "assets/k10_marshal.jpg",
            caption: "五岁险遭亲爹舍弃、闯荡全欧洲比武场挑落五百多名骑士少逢敌手、勒芒火海孤身断后逼退狮心王却绝不杀无甲之敌的中世纪骑士精神化身。",
          })}
          ${renderMediaBlock({
            kind: "artifact",
            id: "archive-templar",
            badge: "第二大章 · 大英图书馆13世纪手抄本真迹",
            title: "圣殿骑士团“双人共骑一马”与黑白双色战旗（马修·帕里斯）",
            img: "assets/ev_templar.jpg",
            caption: "个人清贫、组织永续的中世纪武装跨国银行，依托各地分部与契据印鉴体系经营伦敦至耶路撒冷的保管、借贷与跨地汇兑。",
          })}
          ${renderMediaBlock({
            kind: "artifact",
            id: "archive-arsuf",
            badge: "第二大章 · 19世纪法国大师多雷传世史诗版画",
            title: "1191年阿苏夫战役：狮心王理查单骑突阵激战萨拉丁主力",
            img: "assets/ev_arsuf_dore.jpg",
            caption: "十六天地狱行军与双向“最后一口气”的巅峰心理博弈，奠定了狮心王与萨拉丁交相辉映的千年双雄传奇。",
          })}
          ${renderMediaBlock({
            kind: "artifact",
            id: "archive-statue",
            badge: "第二大章 · 伦敦威斯敏斯特宫实景典藏",
            title: "英国议会大厦正门前的《狮心王理查一世》青铜骑马像",
            img: "assets/ev_richard_statue.jpg",
            caption: "在位十年仅住过半年的英雄王，却以沙场荣光替英格兰挣足面子，并意外练出“离了国王照样转”的制度韧性。",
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
            caption: "揭示亨利一世如何联姻接回盎格鲁-撒克逊末代王室直系近支血脉，以及十九年内战如何通过认干儿子条约和平过渡至金雀花王朝。",
          })}
          ${renderMediaBlock({
            kind: "map",
            id: "archive-m1",
            badge: "历史地理与战役路线图 01 · 第一小章",
            title: "1066年英法地理与三王生死竞速路线图",
            img: "assets/map1_1066_hastings.png",
            caption: "标明诺曼底在法国西北角的精确位置与英吉利海峡跨海距离，完整还原挪威哈拉尔入侵、哈罗德二世25天南北狂奔600公里、威廉跨海血战黑斯廷斯并合围伦敦的全程路线。",
          })}
          ${renderMediaBlock({
            kind: "map",
            id: "archive-m2",
            badge: "历史地理与战役路线图 02 · 第四小章",
            title: "1154—1189 安茹帝国疆域与亨利二世终局路线图",
            img: "assets/map2_angevin_empire.png",
            caption: "直观对比横跨英法、南抵比利牛斯山的庞大安茹帝国与巴黎周边弹丸之地般的法王直辖领地，并标注邦穆兰—勒芒—图尔—希农的1189父子终局路线。",
          })}
          ${renderMediaBlock({
            kind: "map",
            id: "archive-m3",
            badge: "历史地理与战役路线图 03 · 第五小章",
            title: "第三次十字军东征（1190—1192）跨海远征与圣地战局双图",
            img: "assets/map3_third_crusade.png",
            caption: "左图呈现欧洲三王跨海陆东征与埃莉诺翻山送新娘全程路线；右图局部放大巴勒斯坦海岸线，清晰展示阿卡、阿苏夫十六天地狱行军、雅法赠马与贝特努巴掩面止步的地理因果。",
          })}
          ${renderMediaBlock({
            kind: "map",
            id: "archive-m4",
            badge: "历史地理与战役路线图 04 · 第六小章",
            title: "1192—1199 狮心王惊险返航被俘与诺曼底绝唱路线图",
            img: "assets/map4_richard_return_normandy.png",
            caption: "左图看清法国南岸封锁如何迫使理查绕道维也纳被俘、以及七旬老母万里送银赎子与诺丁汉舍伍德位置；右图放大塞纳河盖拉德城堡锁喉之势与沙吕冷箭落幕。",
          })}
        </div>
        <div class="ch-pager">
          <button type="button" class="pager-btn prev" data-goto="0">
            <span class="pager-dir">← 返回卷首重温</span>
            <span class="pager-name">第一小章：为什么英国不立幼主“挟天子”？</span>
          </button>
          <button type="button" class="pager-btn next" data-goto="${lastIdx}">
            <span class="pager-dir">← 返回最新更新章节</span>
            <span class="pager-name">${lastCh.shortTitle}</span>
          </button>
        </div>
      </article>
    `;
  }

  const container = document.getElementById("chaptersContainer");

  // Footnote Floating Popover (hover on desktop, tap/click everywhere)
  const fnPopover = document.createElement("div");
  fnPopover.className = "fn-popover";
  fnPopover.id = "fnPopover";
  fnPopover.setAttribute("role", "dialog");
  fnPopover.setAttribute("aria-hidden", "true");
  fnPopover.innerHTML = `
    <div class="fn-pop-head">
      <span class="fn-pop-badge" id="fnPopBadge"></span>
      <button type="button" class="fn-pop-close" id="fnPopClose" aria-label="关闭注释">×</button>
    </div>
    <div class="fn-pop-label" id="fnPopLabel"></div>
    <div class="fn-pop-body" id="fnPopBody"></div>
    <div class="fn-pop-foot">
      <button type="button" class="fn-pop-jump" id="fnPopJump">跳转至文末完整注释 ↓</button>
    </div>
  `;
  document.body.appendChild(fnPopover);

  const fnPopBadge = document.getElementById("fnPopBadge");
  const fnPopLabel = document.getElementById("fnPopLabel");
  const fnPopBody = document.getElementById("fnPopBody");
  const fnPopClose = document.getElementById("fnPopClose");
  const fnPopJump = document.getElementById("fnPopJump");

  let activeFnBtn = null;
  let activeFnMeta = null;
  let fnHideTimer = null;
  let fnPinnedByClick = false;

  function hideFnPopover() {
    clearTimeout(fnHideTimer);
    fnPopover.classList.remove("open");
    fnPopover.setAttribute("aria-hidden", "true");
    if (activeFnBtn) {
      activeFnBtn.classList.remove("active");
      activeFnBtn = null;
    }
    activeFnMeta = null;
    fnPinnedByClick = false;
  }

  function positionFnPopover(anchorBtn) {
    const rect = anchorBtn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const popW = Math.min(420, vw - margin * 2);
    fnPopover.style.width = popW + "px";

    // Measure height while visible-offscreen or open
    const popH = fnPopover.offsetHeight || 150;
    let left = rect.left + rect.width / 2 - popW / 2;
    left = Math.max(margin, Math.min(vw - popW - margin, left));

    const spaceAbove = rect.top - 72;
    const spaceBelow = vh - rect.bottom - margin;
    let top;
    if (spaceAbove >= popH + 10 || spaceAbove > spaceBelow) {
      top = Math.max(64, rect.top - popH - 10);
    } else {
      top = Math.min(vh - popH - margin, rect.bottom + 10);
    }

    fnPopover.style.left = Math.round(left) + "px";
    fnPopover.style.top = Math.round(top) + "px";
  }

  function showFnPopover(btn, pinned) {
    const chIdx = parseInt(btn.getAttribute("data-fn-ch"), 10);
    const fnNum = parseInt(btn.getAttribute("data-fn-num"), 10);
    const ch = data.chapters[chIdx];
    const fn = ch && ch.footnotes ? ch.footnotes.find((x) => x.num === fnNum) : null;
    if (!fn) return;

    clearTimeout(fnHideTimer);
    if (activeFnBtn && activeFnBtn !== btn) activeFnBtn.classList.remove("active");
    activeFnBtn = btn;
    activeFnMeta = { chIdx, fnNum };
    fnPinnedByClick = pinned;
    btn.classList.add("active");

    fnPopBadge.textContent = `史料原话 · 注 [${fn.num}]`;
    fnPopLabel.textContent = fn.label;
    fnPopBody.innerHTML = fn.html;

    fnPopover.classList.add("open");
    fnPopover.setAttribute("aria-hidden", "false");
    positionFnPopover(btn);
  }

  fnPopClose.addEventListener("click", (e) => {
    e.stopPropagation();
    hideFnPopover();
  });

  fnPopJump.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!activeFnMeta) return;
    const { chIdx, fnNum } = activeFnMeta;
    hideFnPopover();
    const target = document.getElementById(`fn-item-${chIdx}-${fnNum}`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.remove("fn-flash");
      void target.offsetWidth;
      target.classList.add("fn-flash");
      setTimeout(() => target.classList.remove("fn-flash"), 2000);
    }
  });

  fnPopover.addEventListener("mouseenter", () => {
    clearTimeout(fnHideTimer);
  });

  fnPopover.addEventListener("mouseleave", () => {
    if (!fnPinnedByClick) {
      fnHideTimer = setTimeout(hideFnPopover, 180);
    }
  });

  document.addEventListener("click", (e) => {
    if (!fnPopover.classList.contains("open")) return;
    if (fnPopover.contains(e.target)) return;
    if (e.target.closest && e.target.closest(".fn-ref")) return;
    hideFnPopover();
  });

  window.addEventListener("resize", () => {
    if (activeFnBtn && fnPopover.classList.contains("open")) {
      positionFnPopover(activeFnBtn);
    }
  });

  function renderMain() {
    hideFnPopover();
    if (state.viewMode === "single") {
      const ch = data.chapters[state.currentChapter] || data.chapters[0];
      if (ch.acts && ch.acts.length) {
        state.activeActId = ch.acts[0].id;
      }
    } else if (state.viewMode === "all" && data.chapters[0]?.acts?.length) {
      state.activeActId = data.chapters[0].acts[0].id;
    } else {
      state.activeActId = null;
    }

    buildNavButtons();
    renderActRibbon();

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
    updateActiveActOnScroll();
  }

  function bindDynamicEvents() {
    container.querySelectorAll("[data-goto]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = btn.getAttribute("data-goto");
        if (val === "archive") {
          state.viewMode = "archive";
          persistState();
          syncViewButtons();
          renderMain();
          scrollToReader();
        } else {
          const target = parseInt(val, 10);
          state.viewMode = "single";
          syncViewButtons();
          switchChapter(target, true);
        }
      });
    });

    container.querySelectorAll("[data-jump-act]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chIdx = parseInt(btn.getAttribute("data-jump-ch"), 10);
        const actId = btn.getAttribute("data-jump-act");
        jumpToAct(chIdx, actId);
      });
    });

    container.querySelectorAll(".fn-ref").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (activeFnBtn === btn && fnPinnedByClick && fnPopover.classList.contains("open")) {
          hideFnPopover();
        } else {
          showFnPopover(btn, true);
        }
      });
      btn.addEventListener("mouseenter", () => {
        if (window.matchMedia && window.matchMedia("(hover: hover)").matches) {
          if (!fnPinnedByClick) showFnPopover(btn, false);
        }
      });
      btn.addEventListener("mouseleave", () => {
        if (!fnPinnedByClick) {
          fnHideTimer = setTimeout(hideFnPopover, 220);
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
    persistState();
    syncViewButtons();
    renderMain();
    if (doScroll) scrollToReader();
  }

  function jumpToAct(chapterIdx, actId) {
    if (state.viewMode !== "all" && state.currentChapter !== chapterIdx) {
      state.viewMode = "single";
      state.currentChapter = chapterIdx;
      persistState();
      syncViewButtons();
      renderMain();
    }
    requestAnimationFrame(() => {
      const target = document.getElementById(`act-${actId}`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        setActiveAct(actId);
        target.classList.remove("flash-focus");
        void target.offsetWidth;
        target.classList.add("flash-focus");
        setTimeout(() => target.classList.remove("flash-focus"), 1800);
      }
    });
  }

  function jumpToMedia(chapterIdx, mediaId) {
    if (state.viewMode !== "all") {
      state.viewMode = "single";
      state.currentChapter = chapterIdx;
      persistState();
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

  function setActiveAct(actId) {
    if (!actId || state.activeActId === actId) return;
    state.activeActId = actId;

    document.querySelectorAll("[data-ribbon-act]").forEach((pill) => {
      const match = pill.getAttribute("data-ribbon-act") === actId;
      pill.classList.toggle("active", match);
      if (match) {
        pill.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      }
    });

    document.querySelectorAll("[data-sidebar-act]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-sidebar-act") === actId);
    });
  }

  function updateActiveActOnScroll() {
    const anchors = container.querySelectorAll("[data-act-anchor]");
    if (!anchors.length) return;
    const threshold = 165;
    let currentId = anchors[0].getAttribute("data-act-anchor");
    anchors.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top <= threshold) {
        currentId = el.getAttribute("data-act-anchor");
      }
    });
    setActiveAct(currentId);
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
    if (state.currentChapter > maxChapterIdx) state.currentChapter = 0;
    persistState();
    syncViewButtons();
    renderMain();
  });

  btnAll.addEventListener("click", () => {
    state.viewMode = "all";
    persistState();
    syncViewButtons();
    renderMain();
  });

  document.querySelectorAll("[data-size]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-size") === state.fontSize);
    btn.addEventListener("click", () => {
      const sz = btn.getAttribute("data-size");
      state.fontSize = sz;
      persistState();
      document.documentElement.setAttribute("data-fontsize", sz);
      document.querySelectorAll("[data-size]").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  const btnTheme = document.getElementById("btnTheme");
  const themeIcon = document.getElementById("themeIcon");
  const themeLabel = document.getElementById("themeLabel");
  function syncThemeBtn() {
    if (state.theme === "candle") {
      themeIcon.textContent = "☀";
      themeLabel.textContent = "羊皮日间";
    } else {
      themeIcon.textContent = "☾";
      themeLabel.textContent = "烛光夜读";
    }
  }
  syncThemeBtn();
  btnTheme.addEventListener("click", () => {
    state.theme = state.theme === "parchment" ? "candle" : "parchment";
    persistState();
    document.documentElement.setAttribute("data-theme", state.theme);
    syncThemeBtn();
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
    if (e.key === "Escape") {
      if (lb.classList.contains("open")) closeLightbox();
      if (fnPopover.classList.contains("open")) hideFnPopover();
    }
  });

  // Reading Progress Bar + Active Act Scroll-Spy
  const progressBar = document.getElementById("readingProgress");
  let ticking = false;
  window.addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const docH = document.documentElement.scrollHeight - window.innerHeight;
          const pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0;
          progressBar.style.width = pct.toFixed(1) + "%";
          updateActiveActOnScroll();
          if (activeFnBtn && fnPopover.classList.contains("open")) {
            const r = activeFnBtn.getBoundingClientRect();
            if (r.top < 56 || r.bottom > window.innerHeight - 20) {
              hideFnPopover();
            } else {
              positionFnPopover(activeFnBtn);
            }
          }
          ticking = false;
        });
        ticking = true;
      }
    },
    { passive: true }
  );

  // Initial Render
  syncViewButtons();
  renderMain();
})();
