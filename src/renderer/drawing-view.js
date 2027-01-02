"use strict";
class DrawingView {
  constructor() { this.reset(); }
  reset() { this.fit = true; this.x = this.y = 0; this.zoom = 1; }
  layout(w,h,imageWidth,imageHeight) {
    if (!imageWidth || !imageHeight || !w || !h) return;
    if (this.fit) this.zoom = Math.min(1,w/imageWidth,h/imageHeight);
    const clamp = (v,size,limit) => {
      const d = Math.max(0,(size*this.zoom+limit)/2-24);
      return Math.max(-d, Math.min(v,d));
    };
    this.x = clamp(this.x,imageWidth,w);
    this.y = clamp(this.y,imageHeight,h);
  }
  pan(dx,dy) { this.fit=false; this.x+=dx; this.y+=dy; }
  resize(value,cx=0,cy=0) {
    this.fit=false;
    const z = Math.max(Math.min(this.zoom,0.1),Math.min(16,value));
    this.x = cx + (this.x-cx)*z/this.zoom;
    this.y = cy + (this.y-cy)*z/this.zoom;
    this.zoom = z;
  }
  static scrollArea(event,area) {
    if (event.ctrlKey || event.defaultPrevented) return;
    const unit=event.deltaMode===1 ? 20 : event.deltaMode===2 ? area.clientHeight : 1;
    const horizontal=event.shiftKey || Math.abs(event.deltaX)>Math.abs(event.deltaY);
    const delta=(horizontal ? event.deltaX || event.deltaY : event.deltaY)*unit;
    const axis=horizontal ? "scrollLeft" : "scrollTop";
    const before=area[axis];
    area[axis]+=delta;
    if (area[axis]!==before) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  static backdrop(start,end,background) {
    return !!start && start.target===background && end.target===background &&
      start.pointerId===end.pointerId && Math.hypot(end.clientX-start.clientX,end.clientY-start.clientY)<4;
  }
}
if (typeof module!=="undefined") module.exports=DrawingView;
