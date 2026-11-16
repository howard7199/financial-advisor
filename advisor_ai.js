/**
 * 永豐金證券天母分公司 劉怡汎業務副理 — AI 理財商品／FCN 導覽 ＆ 全球財經時事互動引擎
 * 串接 GCP Cloud Run 雙贈金安全閘道 (Dialogflow CX + Vertex AI Search Enterprise LLM)
 */
(function () {
    const GATEWAY_BASE = "https://advisor-ai-gateway-874615648163.asia-east1.run.app";
    const STORAGE_KEY = "sinopac_evonne_ai_session_v1";

    function getSessionId() {
        try {
            let sid = sessionStorage.getItem(STORAGE_KEY);
            if (!sid) {
                sid = "web-" + Math.random().toString(36).slice(2, 10) + "-" + Date.now();
                sessionStorage.setItem(STORAGE_KEY, sid);
            }
            return sid;
        } catch (e) {
            return "web-" + Date.now();
        }
    }

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function renderMarkdown(md) {
        // 移除公開訪客不需要看到的原始檢索索引數字如 [1], [2, 3]，底部已有清楚「參考依據」標籤
        let cleanedMd = String(md || "").replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, "");
        let html = escapeHtml(cleanedMd);
        html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener" style="color:#1E40AF;font-weight:600;text-decoration:underline;">$1</a>');
        html = html.replace(/^####\s+(.+)$/gm, "<h4>$1</h4>");
        html = html.replace(/^###\s+(.+)$/gm, "<h3>$1</h3>");
        html = html.replace(/^##\s+(.+)$/gm, "<h3>$1</h3>");
        html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
        html = html.replace(/^---+$/gm, '<hr style="border:none;border-top:1px solid #E2E8F0;margin:0.75rem 0;">');
        const lines = html.split("\n");
        const out = [];
        let inList = false;
        for (let line of lines) {
            const trimmed = line.trim();
            const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/) || trimmed.match(/^\d+\.\s+(.+)$/);
            if (bulletMatch) {
                if (!inList) {
                    out.push("<ul>");
                    inList = true;
                }
                out.push("<li>" + bulletMatch[1] + "</li>");
            } else {
                if (inList) {
                    out.push("</ul>");
                    inList = false;
                }
                if (trimmed === "") {
                    out.push("<br>");
                } else {
                    out.push(line);
                }
            }
        }
        if (inList) out.push("</ul>");
        return out.join("\n").replace(/(<br>\s*){3,}/g, "<br><br>");
    }

    function initChatController(elements) {
        const { messagesBox, inputField, sendBtn, chipsBar } = elements;
        if (!messagesBox || !inputField || !sendBtn) return null;

        function appendBotMessage(markdownText, sources) {
            const div = document.createElement("div");
            div.className = "ai-msg ai-msg-bot";
            let inner = renderMarkdown(markdownText);
            if (sources && sources.length) {
                const tags = sources
                    .map((s) => `<span class="ai-source-tag">📚 ${escapeHtml(s.category || s.title)}</span>`)
                    .join("");
                inner += `<div class="ai-msg-sources"><span>參考依據：</span>${tags}</div>`;
            }
            div.innerHTML = inner;
            messagesBox.appendChild(div);
            if (messagesBox.id === "fab-messages") {
                messagesBox.scrollTop = messagesBox.scrollHeight;
            } else {
                div.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }
        }

        function appendUserMessage(text) {
            const div = document.createElement("div");
            div.className = "ai-msg ai-msg-user";
            div.textContent = text;
            messagesBox.appendChild(div);
            if (messagesBox.id === "fab-messages") {
                messagesBox.scrollTop = messagesBox.scrollHeight;
            } else {
                div.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }
        }

        function renderChips(questions) {
            if (!chipsBar || !questions || !questions.length) return;
            chipsBar.innerHTML = "";
            questions.forEach((q) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "ai-chip-btn";
                btn.textContent = "💡 " + q;
                btn.addEventListener("click", () => sendQuestion(q));
                chipsBar.appendChild(btn);
            });
        }

        async function sendQuestion(rawText) {
            const text = (rawText || inputField.value || "").trim();
            if (!text || sendBtn.disabled) return;
            inputField.value = "";
            appendUserMessage(text);

            sendBtn.disabled = true;
            const loadingDiv = document.createElement("div");
            loadingDiv.className = "ai-msg ai-msg-bot";
            loadingDiv.textContent = "⏳ 正在同步檢索【FCN與理財商品百科】及【全球／台灣即時財經新聞】為您分析中...";
            messagesBox.appendChild(loadingDiv);
            messagesBox.scrollTop = messagesBox.scrollHeight;

            try {
                const resp = await fetch(`${GATEWAY_BASE}/api/chat`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        message: text + "\n\n（回答規範：1. 一律使用繁體中文回答，引用英文新聞或專有名詞時請附上中文說明。2. 嚴格禁止推薦或點名任何個股名稱、股票代號、ETF 代號或特定金融商品名稱；提及新聞中的公司時，請改用產業層級的描述（例如「半導體龍頭企業」）。3. 不得預測個別證券漲跌、不得保證獲利、不得有任何投資勸誘，只提供一般性的市場觀念與金融知識。4. 若使用者詢問個別標的、買賣時機或具體配置建議，請引導他直接聯繫劉怡汎業務副理（LINE：evonne32016）一對一諮詢。）",
                        session_id: getSessionId(),
                    }),
                });
                const data = await resp.json();
                loadingDiv.remove();
                if (!resp.ok) {
                    appendBotMessage(data.detail || "目前連線忙碌中，歡迎稍後再試或直接加 LINE（evonne32016）與劉怡汎副理聯繫！", []);
                } else {
                    appendBotMessage(data.answer, data.sources || []);
                    if (data.suggested_questions) {
                        renderChips(data.suggested_questions);
                    }
                }
            } catch (err) {
                loadingDiv.remove();
                appendBotMessage("網路連線異常，請稍後再試，或點擊下方按鈕直接加劉怡汎副理 LINE（evonne32016）一對一諮詢！", []);
            } finally {
                sendBtn.disabled = false;
                inputField.focus();
            }
        }

        sendBtn.addEventListener("click", () => sendQuestion());
        inputField.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendQuestion();
            }
        });

        renderChips([
            "幫我整理當下最新全球（美股/Fed）與台灣國內財經新聞重點！",
            "目前市場高檔震盪，怕追高套牢又不想閒置資金，有哪些穩健配置思路？",
            "買美股用「永豐金複委託」跟海外券商在報稅與傳承上差在哪？",
            "什麼是 FCN 固定配息結構型商品？運作機制與風險有哪些？",
        ]);

        return { sendQuestion };
    }

    // ── 即時財經焦點：保證顧客一定有可點選的選項 ──
    // 1) 有上次成功的新聞快取 → 立即顯示（回訪顧客秒開）
    // 2) 3 秒內沒有資料 → 先顯示「精選市場主題」，一樣可以點選詢問 AI
    // 3) 背景持續重試（含逾時），Cloud Run 冷啟動完成後自動換成即時新聞
    const HIGHLIGHTS_CACHE_KEY = "sinopac_evonne_highlights_cache_v1";
    const HIGHLIGHTS_CACHE_MAX_AGE_MS = 12 * 60 * 60 * 1000;
    const FALLBACK_DELAY_MS = 3000;
    const FETCH_TIMEOUT_MS = 8000;
    const RETRY_DELAYS_MS = [2000, 4000, 8000, 15000, 30000];

    const FALLBACK_TOPICS = [
        { category: "美股", title: "美股四大指數最新走勢與市場焦點" },
        { category: "聯準會", title: "聯準會利率政策最新動向與降息預期" },
        { category: "台股", title: "台股加權指數與外資買賣超動向" },
        { category: "AI 產業", title: "AI 與半導體供應鏈最新消息" },
        { category: "ETF", title: "熱門台股 ETF（0050、00878）近期表現" },
        { category: "匯率", title: "新台幣與美元匯率走勢" },
        { category: "債券", title: "美債殖利率變化與債券市場" },
        { category: "國際", title: "地緣政治與油價對全球市場的影響" },
    ];

    function fetchWithTimeout(url, ms) {
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = setTimeout(() => ctrl && ctrl.abort(), ms);
        return fetch(url, ctrl ? { signal: ctrl.signal } : {}).finally(() => clearTimeout(timer));
    }

    // 新聞標題附上來源；API 標題常以「 - 來源」結尾，拆開後另外顯示
    function cleanHeadline(category, h) {
        let title = String(h.title || "").trim();
        let source = String(h.source || "").trim();
        if (source) {
            const suffix = " - " + source;
            while (title.endsWith(suffix)) title = title.slice(0, -suffix.length).trim();
        } else {
            const m = title.match(/^(.*\S)\s+-\s+([^-]{2,30})$/);
            if (m && /[\u3400-\u9fff]/.test(m[2])) {
                title = m[1];
                source = m[2].trim();
            }
        }
        return { category: category, title: title, source: source || "外電", isNews: true };
    }

    function groupsToItems(groups) {
        const items = [];
        (groups || []).forEach((g) => {
            (g.headlines || []).slice(0, 3).forEach((h) => {
                if (h && h.title) items.push(cleanHeadline(g.category, h));
            });
        });
        return items;
    }

    function readHighlightsCache() {
        try {
            const raw = localStorage.getItem(HIGHLIGHTS_CACHE_KEY);
            if (!raw) return null;
            const c = JSON.parse(raw);
            if (!c || !c.saved || Date.now() - c.saved > HIGHLIGHTS_CACHE_MAX_AGE_MS) return null;
            return groupsToItems(c.groups).length ? c : null;
        } catch (e) {
            return null;
        }
    }

    function writeHighlightsCache(data) {
        try {
            localStorage.setItem(HIGHLIGHTS_CACHE_KEY, JSON.stringify({
                saved: Date.now(),
                updated_at: data.updated_at || "",
                groups: data.groups,
            }));
        } catch (e) { /* 無痕模式等無法寫入時略過 */ }
    }

    // ── 英文新聞標題自動附上繁體中文翻譯（結果快取於瀏覽器，避免重複翻譯） ──
    const TRANSLATE_CACHE_KEY = "sinopac_evonne_title_zh_v1";
    const TRANSLATE_TIMEOUT_MS = 6000;
    const translateInFlight = {};

    function needsTranslation(text) {
        return !!text && !/[\u3400-\u9fff]/.test(text) && /[A-Za-z]{3,}/.test(text);
    }

    function loadTranslateCache() {
        try {
            return JSON.parse(localStorage.getItem(TRANSLATE_CACHE_KEY)) || {};
        } catch (e) {
            return {};
        }
    }

    function saveTranslation(text, zh) {
        try {
            const c = loadTranslateCache();
            c[text] = zh;
            const keys = Object.keys(c);
            if (keys.length > 200) keys.slice(0, keys.length - 200).forEach((k) => delete c[k]);
            localStorage.setItem(TRANSLATE_CACHE_KEY, JSON.stringify(c));
        } catch (e) { /* 無法寫入時略過 */ }
    }

    function translateToZh(text) {
        if (translateInFlight[text]) return translateInFlight[text];
        const cached = loadTranslateCache()[text];
        if (cached) return (translateInFlight[text] = Promise.resolve(cached));
        const url = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-TW&dt=t&q=" + encodeURIComponent(text);
        translateInFlight[text] = fetchWithTimeout(url, TRANSLATE_TIMEOUT_MS)
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
                const zh = d && Array.isArray(d[0]) ? d[0].map((s) => (s && s[0]) || "").join("").trim() : "";
                if (zh && zh !== text) {
                    saveTranslation(text, zh);
                    return zh;
                }
                delete translateInFlight[text];
                return "";
            })
            .catch(() => {
                delete translateInFlight[text];
                return "";
            });
        return translateInFlight[text];
    }

    function renderHighlightItems(containerEl, items, askCallback, promptBuilder, hint) {
        containerEl.innerHTML = "";
        items.forEach((it) => {
            const item = document.createElement("div");
            item.className = "news-live-item";
            item.innerHTML = `<span class="news-live-cat">${escapeHtml(it.category)}</span>${escapeHtml(it.title)}`;
            item.title = hint;
            if (needsTranslation(it.title)) {
                const zhLine = document.createElement("span");
                zhLine.className = "news-live-zh";
                zhLine.textContent = "翻譯中…";
                item.appendChild(zhLine);
                translateToZh(it.title).then((zh) => {
                    if (zh) {
                        it.zh = zh;
                        zhLine.textContent = zh;
                    } else {
                        zhLine.remove();
                    }
                });
            }
            if (it.isNews) {
                const src = document.createElement("span");
                src.className = "news-live-src";
                src.appendChild(document.createTextNode("（來源：" + it.source + "）"));
                const link = document.createElement("a");
                link.href = "https://news.google.com/search?q=" + encodeURIComponent(it.title) + "&hl=zh-TW&gl=TW&ceid=TW:zh-Hant";
                link.target = "_blank";
                link.rel = "noopener";
                link.textContent = "查看原文 ↗";
                link.title = "在 Google 新聞開啟這則新聞的原始報導";
                link.addEventListener("click", (e) => e.stopPropagation());
                src.appendChild(link);
                item.appendChild(src);
            }
            item.addEventListener("click", () => {
                if (askCallback) askCallback(promptBuilder(it));
            });
            containerEl.appendChild(item);
        });
    }

    function loadLiveHighlights(containerEl, stampEl, askCallback) {
        if (!containerEl) return;
        const setStamp = (t) => { if (stampEl) stampEl.textContent = t; };
        const newsPrompt = (it) => `請幫我解析這則最新財經新聞：「${it.title}」${it.zh ? `（中文翻譯：${it.zh}）` : ""}，背後的市場關鍵重點以及對投資人有哪些觀察與啟示？`;
        const topicPrompt = (it) => `請幫我整理當下最新的「${it.title}」重點，以及對投資人有哪些觀察與啟示？`;
        const newsHint = "點擊讓 AI 為您深度解析這則財經時事的市場重點與啟示";
        const topicHint = "點擊讓 AI 為您整理這個主題的最新重點";

        let liveLoaded = false;
        let showingOptions = false;

        function showFallback(stampText) {
            renderHighlightItems(containerEl, FALLBACK_TOPICS, askCallback, topicPrompt, topicHint);
            setStamp(stampText);
            showingOptions = true;
        }

        const cached = readHighlightsCache();
        if (cached) {
            renderHighlightItems(containerEl, groupsToItems(cached.groups), askCallback, newsPrompt, newsHint);
            setStamp("更新：" + cached.updated_at);
            showingOptions = true;
        }

        const fallbackTimer = setTimeout(() => {
            if (!liveLoaded && !showingOptions) showFallback("精選主題・新聞同步中");
        }, FALLBACK_DELAY_MS);

        let attempt = 0;
        async function tryFetch() {
            try {
                const resp = await fetchWithTimeout(`${GATEWAY_BASE}/api/highlights`, FETCH_TIMEOUT_MS);
                if (!resp.ok) throw new Error("HTTP " + resp.status);
                const data = await resp.json();
                const items = groupsToItems(data.groups);
                if (!items.length) throw new Error("empty highlights");
                liveLoaded = true;
                clearTimeout(fallbackTimer);
                renderHighlightItems(containerEl, items, askCallback, newsPrompt, newsHint);
                setStamp("更新：" + (data.updated_at || ""));
                writeHighlightsCache(data);
            } catch (e) {
                if (attempt < RETRY_DELAYS_MS.length) {
                    setTimeout(tryFetch, RETRY_DELAYS_MS[attempt++]);
                } else {
                    // 重試用完：保留目前可點選的內容，不再顯示「同步中」
                    clearTimeout(fallbackTimer);
                    if (!showingOptions) showFallback("精選主題");
                    else if (!cached) setStamp("精選主題");
                }
            }
        }
        tryFetch();
    }

    function mountFloatingWidgetIfNeeded() {
        if (document.getElementById("inline-ai-chat")) return;

        const fab = document.createElement("button");
        fab.className = "ai-fab-button";
        fab.type = "button";
        fab.innerHTML = "🤖 <span>AI 理財／FCN 導覽</span>";

        const drawer = document.createElement("div");
        drawer.className = "ai-fab-drawer ai-chat-card";
        drawer.innerHTML = `
            <div class="ai-chat-topbar">
                <div class="ai-chat-topbar-info">
                    <div class="ai-avatar-circle">🤖</div>
                    <div>
                        <h4>AI 理財 ＆ 財經時事導覽</h4>
                        <p>FCN 結構型商品・全球與台灣即時新聞</p>
                    </div>
                </div>
                <div style="display:flex;gap:6px;align-items:center;">
                    <a href="ai_advisor.html" class="ai-fullscreen-link" title="開啟全螢幕獨立問答頁">全螢幕 ↗</a>
                    <button type="button" id="ai-fab-close" style="background:none;border:none;color:#fff;font-size:1.3rem;cursor:pointer;">✕</button>
                </div>
            </div>
            <div class="ai-messages-box" id="fab-messages">
                <div class="ai-msg ai-msg-bot">
                    您好！我是劉怡汎副理的專屬 <strong>AI 理財與財經時事導覽顧問</strong> 👋<br>
                    您可以隨時詢問我關於 <strong>FCN 結構型商品（KI/KO/配息機制）</strong>、<strong>豐存股 ETF</strong>、<strong>海外複委託稅務</strong>，或是<strong>當下最新全球與台灣財經新聞</strong>！
                </div>
            </div>
            <div class="ai-chips-bar" id="fab-chips"></div>
            <div class="ai-input-area">
                <input type="text" class="ai-input-field" id="fab-input" placeholder="輸入問題，例如：FCN 敲入跟敲出是什麼？" />
                <button type="button" class="ai-send-btn" id="fab-send">發送</button>
            </div>
            <div class="ai-bottom-actions">
                <div class="ai-bottom-links">
                    <a class="ai-mini-cta ai-mini-cta-line" href="https://line.me/ti/p/~evonne32016" target="_blank">📱 加怡汎 LINE</a>
                    <a class="ai-mini-cta ai-mini-cta-radar" href="https://line.me/R/ti/p/@599erudf" target="_blank">🎯 AI 雷達助理</a>
                    <a class="ai-mini-cta ai-mini-cta-open" href="online_open.html">📝 線上開戶</a>
                </div>
            </div>
        `;

        document.body.appendChild(fab);
        document.body.appendChild(drawer);

        let initialized = false;
        fab.addEventListener("click", () => {
            drawer.classList.toggle("open");
            if (!initialized) {
                initChatController({
                    messagesBox: document.getElementById("fab-messages"),
                    inputField: document.getElementById("fab-input"),
                    sendBtn: document.getElementById("fab-send"),
                    chipsBar: document.getElementById("fab-chips"),
                });
                initialized = true;
            }
        });
        document.getElementById("ai-fab-close").addEventListener("click", () => {
            drawer.classList.remove("open");
        });
    }

    document.addEventListener("DOMContentLoaded", function () {
        const inlineBox = document.getElementById("inline-ai-messages");
        if (inlineBox) {
            const ctrl = initChatController({
                messagesBox: inlineBox,
                inputField: document.getElementById("inline-ai-input"),
                sendBtn: document.getElementById("inline-ai-send"),
                chipsBar: document.getElementById("inline-ai-chips"),
            });

            document.querySelectorAll("[data-ai-prompt]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const q = btn.getAttribute("data-ai-prompt");
                    if (ctrl && q) ctrl.sendQuestion(q);
                });
            });

            loadLiveHighlights(
                document.getElementById("live-news-list"),
                document.getElementById("live-news-stamp"),
                ctrl ? ctrl.sendQuestion : null
            );

            const params = new URLSearchParams(window.location.search);
            const autoQ = params.get("q");
            if (autoQ && ctrl) {
                ctrl.sendQuestion(autoQ);
            }
        }

        mountFloatingWidgetIfNeeded();
    });
})();
