"use strict";
window.drawings = (() => {
  const languages = {mermaid:"Mermaid", plantuml:"PlantUML", flowchart:"Flowchart", graphviz:"Graphviz"};
  const scripts = new Map();
  const widgets = new WeakMap();
  let editor, locked, dirty, active, draft, modal, serial = 0;
  const style = new CSSStyleSheet();
  const moduleUrl = document.currentScript.src;
  const css = fetch(new URL("diagrams.css", moduleUrl)).then(r => r.text()).then(s => style.replace(s));
  function el(parent, tag, cls, text) {
    const node = document.createElement(tag);
    node.className = cls;
    if (text != null) node.textContent = text;
    parent.append(node);
    return node;
  }
  function button(parent, label, title, action) {
    const b = el(parent,"button","",label);
    b.type = "button";
    b.title = title;
    b.setAttribute("aria-label",title);
    b.onclick = action;
    return b;
  }
  function drag(node, move, done = () => {}) {
    node.onpointerdown = e => {
      if (e.button || e.target.closest("button,select")) return;
      node.setPointerCapture(e.pointerId);
      let x = e.clientX, y = e.clientY;
      node.onpointermove = p => {
        move(p.clientX-x, p.clientY-y);
        x = p.clientX; y = p.clientY;
      };
      node.onlostpointercapture = () => { node.onpointermove = null; done(); };
    };
  }
  function load(file, id, global) {
    if (window[global]) return Promise.resolve();
    if (!scripts.has(file)) scripts.set(file,new Promise((resolve,reject) => {
      let s = document.getElementById(id);
      if (!s) {
        s = document.createElement("script");
        s.id = id;
        s.src = new URL("../../vendor/vditor/dist/js/" + file, moduleUrl).href;
        document.head.append(s);
      }
      s.addEventListener("load",resolve,{once:true});
      s.addEventListener("error",()=>{
        scripts.delete(file);
        s.remove();
        reject(Error("无法加载本地绘图组件"));
      },{once:true});
    }));
    return scripts.get(file);
  }
  function svgUrl(svg) {
    // Percentage-sized Mermaid SVGs otherwise inherit a small default image viewport.
    const doc=new DOMParser().parseFromString(svg,"image/svg+xml");
    const root=doc.documentElement;
    if (root.localName!=="svg") throw Error("无法解析绘图结果");
    const size=root.viewBox.baseVal;
    if (size.width && size.height && (!root.hasAttribute("width") || root.getAttribute("width").includes("%"))) {
      root.setAttribute("width",size.width);
      root.setAttribute("height",size.height);
    }
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(root));
  }
  async function localPlant(source, node) {
    if (node.closest(".vditor-ir,.rd-markdown")) return;
    const result = await window.api.plantuml(source);
    node.replaceChildren();
    if (result.error) node.textContent = result.error;
    else el(node,"img","").src = svgUrl(result.svg);
  }
  async function render(lang, source) {
    if (lang === "plantuml") {
      const result = await window.api.plantuml(source);
      if (result.error) throw Error(result.error);
      return result.svg;
    }
    if (lang === "graphviz" || lang === "dot") {
      await load("graphviz/viz.js","drawViz","Viz");
      const viz = await Viz.instance();
      return viz.renderString(source,{format:"svg"});
    }
    const id = "draw" + (++serial);
    if (lang === "mermaid") {
      await load("mermaid/mermaid.min.js","vditorMermaidScript","mermaid");
      mermaid.initialize({startOnLoad:false,securityLevel:"strict",suppressErrorRendering:true});
      try { return (await mermaid.render(id,source)).svg; }
      finally { document.getElementById("d"+id)?.remove(); }
    }
    await load("flowchart.js/flowchart.min.js","vditorFlowchartScript","flowchart");
    const tmp = el(document.body,"div","");
    tmp.style.cssText = "position:fixed;left:-100000px";
    try {
      flowchart.parse(source).drawSVG(tmp);
      return new XMLSerializer().serializeToString(tmp.querySelector("svg"));
    } finally { tmp.remove(); }
  }

  // Rebuild just the selectable glyphs. Never mount source markup, links,
  // event handlers or stylesheets from a diagram in the editor.
  function textLayer(img) {
    const xml = decodeURIComponent(img.src.slice(img.src.indexOf(",")+1));
    const source = new DOMParser().parseFromString(xml,"image/svg+xml").documentElement;
    const svg = tag => document.createElementNS("http://www.w3.org/2000/svg",tag);
    const layer = svg("svg");
    layer.classList.add("text-layer");
    const attrs = ["transform","x","y","dx","dy","font-size","font-family","font-weight",
      "font-style","text-anchor","dominant-baseline","textLength","lengthAdjust"];
    function copy(node,parent) {
      const tag=node.localName;
      if (["defs","style","script","title","desc","clipPath","mask"].includes(tag)) return;
      const label=tag==="foreignObject";
      const text=tag==="text" || tag==="tspan";
      if (!text && !label && !node.querySelector("text,foreignObject")) return;
      const item=tag==="svg" && node===source ? layer : svg(text || label ? tag : "g");
      if (item!==layer) parent.append(item);
      for (const a of attrs) if (node.hasAttribute(a)) item.setAttribute(a,node.getAttribute(a));
      for (const prop of ["font-size","font-family","font-weight","font-style","text-anchor"]) {
        if (node.style?.getPropertyValue(prop)) item.style.setProperty(prop,node.style.getPropertyValue(prop));
      }
      if (label) {
        for (const a of ["width","height"]) item.setAttribute(a,node.getAttribute(a)||"0");
        const div=el(item,"div","label");
        const content=node.cloneNode(true);
        content.querySelectorAll("br").forEach(br=>br.replaceWith("\n"));
        div.textContent=content.textContent;
        return;
      }
      for (const child of node.childNodes) {
        if (child.nodeType===1) copy(child,item);
        else if (text && child.nodeType===3) item.append(child.data);
      }
    }
    copy(source,null);
    layer.setAttribute("viewBox",source.getAttribute("viewBox") || "0 0 "+img.naturalWidth+" "+img.naturalHeight);
    if (source.hasAttribute("preserveAspectRatio")) layer.setAttribute("preserveAspectRatio",source.getAttribute("preserveAspectRatio"));
    return layer;
  }

  function viewer(parent, full = false, diagram = false) {
    const pane = el(parent,"div","pane");
    const viewport = el(pane,"div","viewport");
    const stage = el(viewport,"div","stage");
    const img = el(stage,"img","art");
    img.draggable = false;
    const bar = el(pane,"div","tools");
    const state = new DrawingView();
    let layer, selecting=false;
    img.isDiagram=diagram;
    if (diagram) {
      const hand=button(bar,"","拖动图片",()=>{
        selecting=!selecting;
        if (selecting && !layer) {
          layer=textLayer(img);
          stage.append(layer);
        }
        if (!selecting && layer?.contains(getSelection().anchorNode)) getSelection().removeAllRanges();
        syncHand();
      });
      hand.className="hand";
      hand.innerHTML='<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 13V5a1.7 1.7 0 0 1 3.4 0v6-8a1.7 1.7 0 0 1 3.4 0v8-6a1.7 1.7 0 0 1 3.4 0v7-4a1.7 1.7 0 0 1 3.4 0v7a7 7 0 0 1-7 7h-1a8 8 0 0 1-6-3L2 12a1.9 1.9 0 0 1 3-2z"/></svg>';
      function syncHand() {
        hand.setAttribute("aria-pressed",String(!selecting));
        hand.title=selecting?"点击恢复拖动图片":"点击选择并复制图中文字";
        stage.classList.toggle("selecting",selecting);
      }
      syncHand();
    }
    const scale = factor => resize(state.zoom * factor);
    button(bar,"−","缩小",()=>scale(1/1.2));
    const percent = el(bar,"span","percent","100%");
    button(bar,"＋","放大",()=>scale(1.2));
    button(bar,"适应","适应窗口",reset);
    button(bar,"1:1","原始尺寸",()=>resize(1));
    button(bar,"↺","重置",reset);
    if (!full) button(bar,"⛶","全窗口预览",()=>open(img));
    function paint() {
      if (!pane.clientWidth || !pane.clientHeight || !img.naturalWidth) return;
      state.layout(pane.clientWidth,pane.clientHeight,img.naturalWidth,img.naturalHeight);
      const {zoom}=state;
      const w=img.naturalWidth*zoom,h=img.naturalHeight*zoom;
      stage.style.width=w+"px";
      stage.style.height=h+"px";
      img.style.transform="scale("+zoom+")";
      viewport.scrollLeft=(w-viewport.clientWidth)/2-state.x;
      viewport.scrollTop=(h-viewport.clientHeight)/2-state.y;
      bar.style.setProperty("--scroll-x",pane.clientWidth-viewport.clientWidth+"px");
      bar.style.setProperty("--scroll-y",pane.clientHeight-viewport.clientHeight+"px");
      percent.textContent = Math.round(zoom*100)+"%";
    }
    function reset() {
      state.reset();
      if (!img.hasAttribute("src")) { layer?.remove(); layer=null; stage.style.width=stage.style.height="0px"; }
      else paint();
    }
    function resize(value,cx=0,cy=0) {
      state.x=(viewport.scrollWidth-viewport.clientWidth)/2-viewport.scrollLeft;
      state.y=(viewport.scrollHeight-viewport.clientHeight)/2-viewport.scrollTop;
      state.resize(value,cx,cy);
      paint();
    }
    pane.onwheel = e => {
      if (e.target.closest(".warning")) return;
      if (!e.ctrlKey) {
        DrawingView.scrollArea(e,viewport);
        if (full) e.preventDefault();
        return;
      }
      e.preventDefault(); e.stopPropagation();
      const r = viewport.getBoundingClientRect();
      resize(state.zoom*Math.exp(-e.deltaY*0.002),e.clientX-r.left-viewport.clientWidth/2,e.clientY-r.top-viewport.clientHeight/2);
    };
    drag(img,(dx,dy)=>viewport.scrollBy(-dx,-dy));
    img.ondblclick = () => full ? state.fit ? resize(1) : reset() : open(img);
    const observer = new ResizeObserver(()=>{
      if (!state.fit && viewport.clientWidth && viewport.clientHeight) {
        state.x=Math.max(0,viewport.scrollWidth-viewport.clientWidth)/2-viewport.scrollLeft;
        state.y=Math.max(0,viewport.scrollHeight-viewport.clientHeight)/2-viewport.scrollTop;
      }
      paint();
    });
    observer.observe(pane);
    img.onload = ()=>{
      layer?.remove();
      layer=null;
      if (selecting) {
        layer=textLayer(img);
        stage.append(layer);
      }
      reset();
    };
    return {pane,viewport,img,reset,dispose:()=>observer.disconnect()};
  }

  function open(original) {
    if (modal || !original.naturalWidth) return;
    const focus = document.activeElement;
    const focused = focus?.shadowRoot?.activeElement || focus;
    const selection = getSelection();
    const range = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    const dialog = modal = el(document.body,"dialog","draw-modal");
    dialog.style.cssText = "position:fixed;inset:0;margin:0;padding:0;border:none;width:100vw;height:100vh;max-width:none;max-height:none;background:#15171bec;color:white;overflow:hidden";
    const root = el(dialog,"div","").attachShadow({mode:"open"});
    root.adoptedStyleSheets = [style];
    const view = viewer(root,true,original.isDiagram);
    view.pane.classList.add("full");
    view.img.src = original.src;
    button(root,"×","关闭",()=>dialog.close()).className="close";
    let down;
    view.pane.onpointerdown = e => {
      down = e.target === view.viewport && e.offsetX<view.viewport.clientWidth && e.offsetY<view.viewport.clientHeight && !e.button ? e : null;
    };
    view.pane.onpointermove = e => {
      if (down && down.pointerId===e.pointerId && !DrawingView.backdrop(down,e,view.viewport)) down=null;
    };
    view.pane.onpointercancel = view.pane.onpointerleave = () => { down=null; };
    view.pane.onpointerup = e => {
      if (DrawingView.backdrop(down,e,view.viewport)) dialog.close();
      down = null;
    };
    dialog.onclose = () => {
      view.dispose(); dialog.remove(); modal=null;
      if (focused?.isConnected) focused.focus({preventScroll:true});
      if (range?.startContainer.isConnected && !focus?.shadowRoot) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
      window.dispatchEvent(new Event("draw-closed"));
    };
    window.dispatchEvent(new Event("draw-open"));
    dialog.showModal();
  }
  window.addEventListener("keydown",e=>{
    if (!modal) return;
    e.stopImmediatePropagation();
    if (e.key==="Escape") modal.close();
  },true);


  function activate(widget) {
    if (active === widget) return;
    active?.box.classList.remove("active");
    if (draft && draft !== widget) draft.cancel();
    active = widget;
    active?.box.classList.add("active");
  }
  document.addEventListener("pointerdown",e=>{
    if (!modal && !e.composedPath().includes(active?.box)) activate(null);
  },true);

  function mount(host, code, original, initial = false, readOnly = false) {
    if (host.shadowRoot) return;
    // Keep controls out of Vditor’s serialized light DOM.
    const root = host.attachShadow({mode:"open"});
    root.adoptedStyleSheets=[style];
    const box = el(root,"div","box");
    if (host.matches("span")) host.style.display="block";
    const widget = {box};
    widgets.set(host,widget);
    host.contentEditable="false";
    box.addEventListener("pointerdown",()=>activate(widget));
    for (const type of ["click","dblclick","mousedown","mouseup","keydown","keyup","input","beforeinput","paste","copy","cut","drop"]) {
      root.addEventListener(type,e=>e.stopPropagation());
    }
    const head = el(box,"div","head");
    const body = el(box,"div","body");
    const edit = el(body,"div","edit");
    const lines = el(edit,"pre","lines");
    const highlight = el(edit,"pre","highlight");
    const input = el(edit,"textarea","source");
    input.spellcheck=false;
    input.wrap="off";
    edit.onwheel=e=>DrawingView.scrollArea(e,input);
    input.placeholder="输入或粘贴绘图代码";
    input.setAttribute("aria-label","绘图源码");
    const split = el(body,"div","split");
    const view = viewer(body,false,!original);
    view.img.onerror=()=>{ msg.textContent="无法显示图像"; warning.hidden=false; retry.hidden=!!original; };
    const warning = el(view.pane,"div","warning");
    const msg = el(warning,"span","");
    const retry = button(warning,"重试","重试",()=>update(0));
    const grip = el(box,"div","grip");
    grip.title="拖动调整高度，双击恢复";
    let height, timer, token=0, mode="即时";
    let lang = initial ? "mermaid" : code?.className.match(/language-(\w+)/)?.[1];
    let raw = code?.textContent.replace(/\n$/,"") || "";
    input.value=raw;
    const controls = new Map();
    function autoHeight() {
      const {naturalWidth:w,naturalHeight:h}=view.img;
      const auto = w ? Math.max(64,Math.min(innerHeight*.7,h*Math.min(1,body.clientWidth/w))) : 160;
      const errorHeight=warning.hidden ? 0 : 48 + Math.min(200,warning.scrollHeight);
      body.style.height=(height || (mode==="即时"?Math.max(auto,errorHeight):mode==="源码"?360:420))+"px";
    }
    const observer = new ResizeObserver(autoHeight);
    observer.observe(box);
    observer.observe(warning);
    view.img.addEventListener("load",autoHeight);
    drag(grip,(_,dy)=>{
      height=Math.max(160,Math.min(innerHeight*1.5,body.offsetHeight+dy));
      autoHeight();
    });
    grip.ondblclick=()=>{height=0;autoHeight();};
    drag(split,dx=>{
      edit.style.flexBasis=Math.max(15,Math.min(85,100*(edit.offsetWidth+dx)/body.clientWidth))+"%";
    });
    widget.dispose=()=>{clearTimeout(timer);token++;observer.disconnect();view.dispose();};
    widget.cancel=()=>{
      if (draft !== widget) return;
      draft=null;
      widget.dispose();
      host.remove();
    };
    function setMode(next) {
      mode=next;
      box.dataset.mode=mode;
      for(const [name,b] of controls) b.setAttribute("aria-pressed",String(mode===name));
      autoHeight();
      if (mode!=="即时" && !readOnly) input.focus({preventScroll:true});
    }
    widget.reset=()=>setMode("即时");
    function update(delay) {
      clearTimeout(timer);
      const revision=++token;
      if (!raw.trim()) {
        view.img.removeAttribute("src");
        view.reset();
        msg.textContent="等待绘图代码";
        retry.hidden=true; warning.hidden=false;
        return;
      }
      timer=setTimeout(async()=>{
        try {
          const svg=await render(lang,raw);
          if (revision!==token || !host.isConnected) return;
          view.img.src=svgUrl(svg);
          warning.hidden=true;
        } catch(e) {
          if (revision!==token) return;
          msg.textContent=(view.img.hasAttribute("src")?"预览未更新 · ":"")+e.message.slice(0,400);
          warning.hidden=false; retry.hidden=false;
        }
      },delay);
    }
    function syncHighlight() {
      lines.textContent=Array.from({length:input.value.split("\n").length},(_,i)=>i+1).join("\n");
      highlight.replaceChildren();
      for(const part of input.value.split(/(%%[^\n]*|\/\/[^\n]*|"[^"\n]*"|[-=.]+>|@\w+|\b(?:graph|flowchart|digraph|sequenceDiagram|classDiagram|stateDiagram|participant|actor|subgraph|end|alt|else|loop|note|class|node|edge|TD|LR|TB)\b)/g).entries()) {
        if (part[0]%2) el(highlight,"span","token",part[1]);
        else highlight.append(part[1]);
      }
      input.onscroll();
    }
    input.onscroll=()=>{
      highlight.style.clipPath="inset(0 0 0 "+input.scrollLeft+"px)";
      lines.style.transform="translateY("+(-input.scrollTop)+"px)";
      highlight.style.transform="translate("+(-input.scrollLeft)+"px,"+(-input.scrollTop)+"px)";
    };
    function commit() {
      if (locked() || readOnly) return;
      raw=input.value;
      syncHighlight();
      if (draft===widget) {
        if (!raw.trim()) return;
        draft=null;
        host.splitParagraph?.();
        delete host.splitParagraph;
        const template=document.createElement("template");
        template.innerHTML=editor.vditor.lute.Md2VditorIRDOM("~~~"+lang+"\nplaceholder\n~~~");
        const block=template.content.firstElementChild;
        for(const attr of block.attributes) host.setAttribute(attr.name,attr.value);
        host.replaceChildren(...block.childNodes);
        code=host.querySelector("pre > code");
        head.querySelector(".cancel")?.remove();
      }
      const info=host.querySelector('[data-type="code-block-info"]');
      info.textContent="\u200b"+lang;
      code.className="language-"+lang;
      code.textContent=raw+"\n";
      const preview=host.querySelector(".vditor-ir__preview");
      const content=document.createElement("div");
      content.className=code.className; content.textContent=raw;
      preview.replaceChildren(content);
      dirty();
      update(300);
    }
    if (original) {
      head.hidden=true;
      warning.hidden=true;
      view.img.src=original.currentSrc || original.src;
      view.img.alt=original.alt;
      if (host.matches('[data-type="img"]') && !locked()) {
        const slot=el(root,"slot","");
        slot.hidden=true;
        const leave=()=>{
          slot.hidden=true;box.hidden=false;
          host.contentEditable="false";
          host.classList.remove("vditor-ir__node--expand");
          widget.refresh();
        };
        button(view.pane.querySelector(".tools"),"✎","编辑图片属性",()=>{
          host.removeAttribute("contenteditable");
          box.hidden=true;slot.hidden=false;
          host.classList.add("vditor-ir__node--expand");
          const url=host.querySelector(".vditor-ir__marker--link");
          if(url) getSelection().selectAllChildren(url);
          document.addEventListener("pointerdown",function outside(e){
            if (!host.contains(e.target)) {
              document.removeEventListener("pointerdown",outside,true);
              leave();
            }
          },true);
        });
      }
      widget.refresh=()=>{
        if (original.src && view.img.src!==original.src) view.img.src=original.src;
      };
    } else {
      if (readOnly) head.hidden=true;
      el(head,"strong","","文本绘图");
      const select=el(head,"select","");
      select.setAttribute("aria-label","绘图语言");
      for(const [key,name] of Object.entries(languages)) el(select,"option","",name).value=key;
      select.value=lang==="dot"?"graphviz":lang;
      const remove=button(head,"","删除文本绘图",()=>{
        if (locked() || readOnly || !host.isConnected) return;
        if (draft===widget) { activate(null); return; }
        const v=editor.vditor;
        const ir=v.ir.element;
        if (v.currentMode!=="ir" || !ir.contains(host)) return;
        activate(null);
        ir.focus({preventScroll:true});
        const parent=host.parentNode;
        const index=Array.prototype.indexOf.call(parent.childNodes,host);
        getSelection().collapse(parent,index);
        v.undo.addToUndoStack(v);
        host.remove();
        if (!ir.firstElementChild) {
          const p=el(ir,"p","");
          p.dataset.block="0";
          p.append(document.createElement("br"));
          getSelection().collapse(p,0);
        } else {
          getSelection().collapse(parent,Math.min(index,parent.childNodes.length));
        }
        v.undo.addToUndoStack(v);
        dirty();
      });
      remove.className="delete-diagram";
      remove.innerHTML='<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7m4-7v7"/></svg>';
      widget.syncLock=()=>{remove.hidden=select.disabled=input.readOnly=locked() || readOnly;};
      widget.syncLock();
      select.onchange=()=>{lang=select.value;commit();};
      for(const name of ["即时","源码","分屏"]) controls.set(name,button(head,name,name,()=>setMode(name)));
      if (initial) button(head,"取消","取消新建",widget.cancel).className="cancel";
      input.oninput=commit;
      input.onkeydown=e=>{
        if (e.key==="Escape") { if (draft===widget) widget.cancel(); else setMode("即时"); }
        if (e.key==="Tab" && !input.readOnly) {
          e.preventDefault();
          document.execCommand("insertText",false,"  ");
        }
      };
      syncHighlight();
      update(0);
    }
    if (initial) { draft=widget;activate(widget); }
    setMode(initial?"分屏":"即时");
  }

  // Linked images and inline icons keep the editor's own link and text layout.
  function inlinePreview() {
    const trigger=button(document.body,"⛶","全窗口预览",()=>open(current));
    trigger.style.cssText="position:fixed;z-index:9999;background:#242933;color:white;border-radius:4px;padding:4px 7px;cursor:pointer";
    trigger.hidden=true;
    let current;
    const hide=()=>{trigger.hidden=true;};
    document.addEventListener("mouseover",e=>{
      if(e.target===trigger) return;
      hide();
      if (modal || !e.target.matches?.(".vditor-ir img,.rd-markdown img") || e.target.closest("pre")) return;
      current=e.target;
      const rect=current.getBoundingClientRect();
      trigger.style.left=Math.max(0,rect.right-24)+"px";
      trigger.style.top=Math.max(0,rect.top-8)+"px";
      trigger.hidden=false;
    });
    window.addEventListener("scroll",hide,true);
    window.addEventListener("draw-open",hide);
  }

  function create() {
    if (locked()) return;
    draft?.cancel();
    const ir=editor.vditor.ir.element;
    const sel=getSelection();
    const anchor=sel.anchorNode;
    const host=document.createElement("div");
    const row=anchor && ir.contains(anchor) && anchor!==ir ?
      (anchor.nodeType===1?anchor:anchor.parentElement).closest("[data-block]"):null;
    if (row) {
      row.after(host);
      if (row.matches("p") && sel.rangeCount && sel.isCollapsed) {
        const tail=sel.getRangeAt(0).cloneRange();
        tail.setEnd(row,row.childNodes.length);
        // Split prose only when the first nonblank input commits the draft.
        host.splitParagraph=()=>{
          if (!row.isConnected || !tail.toString()) return;
          const rest=row.cloneNode(false);
          rest.append(tail.extractContents());
          host.after(rest);
          if (!row.textContent && !row.querySelector("img")) row.remove();
        };
      }
    }
    else if (anchor===ir) ir.insertBefore(host,ir.childNodes[sel.anchorOffset]||null);
    else ir.append(host);
    mount(host,null,null,true);
    host.scrollIntoView({block:"nearest"});
  }

  function scan(target) {
    const selector = ".vditor-ir [data-type=code-block],.vditor-ir [data-type=img],.rd-image-view,.rd-markdown pre,.rd-markdown div:is(.language-mermaid,.language-flowchart,.language-graphviz,.language-plantuml),.rd-markdown img";
    const items=[...target.querySelectorAll(selector)];
    if (target.matches(selector)) items.unshift(target);
    for(let host of items) {
      if (!host.isConnected || host.getRootNode()!==document) continue;
      if (host.parentElement && widgets.has(host.parentElement)) continue;
      if (widgets.has(host)) {widgets.get(host).refresh?.();continue;}
      const reader=!!host.closest(".rd-markdown");
      if (reader && host.closest("pre")?.parentNode?.shadowRoot) continue;
      const code=host.querySelector("pre.vditor-ir__marker--pre > code") ||
        (reader && (host.matches("pre") ? host.querySelector("[class*=language-]") : host.matches("div") ? host : null));
      if (code && /\blanguage-(mermaid|plantuml|graphviz|dot|flowchart)\b/.test(code.className)) {
        if (reader && host.matches("pre")) {
          const wrap=document.createElement("div");
          host.replaceWith(wrap);wrap.append(host);host=wrap;
        }
        mount(host,code,null,false,reader);
      } else if (!code) {
        const img=host.matches("img")?host:host.querySelector("img");
        if (!img || !img.src || img.closest("pre,[data-type=code-block]")) continue;
        if (host.matches("img")) host=img.parentElement;
        if (host.closest("a,[data-type=a]")) continue;
        if (host.matches("span") && [...host.parentNode.childNodes].some(n=>n!==host && (n.textContent.trim() || n.nodeName==="IMG"))) continue;
        if (reader && (!host.matches("p") || host.textContent.trim() || host.childElementCount!==1)) continue;
        mount(host,null,img);
      }
    }
  }

  function connect(instance,isLocked,onChange) {
    editor=instance; locked=isLocked; dirty=onChange;
    css.then(()=>{
      inlinePreview();
      const observer=new MutationObserver(records=>{
        for(const r of records) {
          for(const n of r.removedNodes) {
            if (n.nodeType!==1 || n.isConnected) continue;
            widgets.get(n)?.dispose();
            n.querySelectorAll("[contenteditable=false]").forEach(h=>widgets.get(h)?.dispose());
          }
          for(const n of r.addedNodes) if (n.nodeType===1) scan(n);
          if (r.target.nodeType===1 && r.target.matches(".rd-image-view,[data-type=img],[data-type=code-block]")) scan(r.target);
        }
      });
      observer.observe(document.body,{childList:true,subtree:true});
      scan(document.body);
    });
  }
  function reset() {
    draft?.cancel();
    editor?.vditor.ir.element.querySelectorAll('[data-type="code-block"]').forEach(node=>widgets.get(node)?.reset?.());
  }
  function syncLock() {
    if (!editor) return;
    if (locked()) draft?.cancel();
    editor.vditor.ir.element.querySelectorAll('[data-type="code-block"]').forEach(node=>widgets.get(node)?.syncLock?.());
  }
  return {connect,create,localPlant,reset,syncLock};
})();
