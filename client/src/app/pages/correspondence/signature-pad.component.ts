import {Component,ElementRef,EventEmitter,Output,ViewChild} from '@angular/core';

@Component({selector:'app-signature-pad',standalone:true,template:`
  <div class="signature-pad-wrap">
    <canvas #pad width="900" height="240" aria-label="Área para firmar con el dedo, lápiz o mouse"
      (pointerdown)="start($event)" (pointermove)="move($event)" (pointerup)="finish($event)"
      (pointercancel)="finish($event)" (pointerleave)="finish($event)"></canvas>
    <span class="signature-placeholder" [hidden]="hasInk">Firma aquí</span>
  </div>
  <button class="signature-clear" type="button" (click)="clear()">Limpiar firma</button>
`,styles:[`
  :host{display:grid;gap:.4rem}.signature-pad-wrap{position:relative;overflow:hidden;border:1px dashed #99b5d5;border-radius:10px;background:repeating-linear-gradient(#fff,#fff 39px,#edf2f8 40px,#fff 41px)}
  canvas{position:relative;z-index:1;display:block;width:100%;height:132px;touch-action:none;cursor:crosshair}
  .signature-placeholder{position:absolute;left:12px;bottom:10px;color:#9aa9bd;font-size:.74rem;pointer-events:none}
  .signature-clear{justify-self:end;padding:.3rem .2rem;border:0;background:transparent;color:#07519e;font:inherit;font-size:.74rem;font-weight:700;cursor:pointer}
`],})
export class SignaturePadComponent{
  @Output() signatureChange=new EventEmitter<string>();
  private context:CanvasRenderingContext2D|null=null;
  private drawing=false;
  hasInk=false;
  @ViewChild('pad') set padRef(ref:ElementRef<HTMLCanvasElement>|undefined){
    if(!ref)return;
    this.context=ref.nativeElement.getContext('2d');
    if(this.context){this.context.strokeStyle='#03173c';this.context.lineWidth=4;this.context.lineCap='round';this.context.lineJoin='round'}
  }
  start(event:PointerEvent){
    if(!this.context)return;
    event.preventDefault();this.drawing=true;(event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);
    const point=this.point(event);this.context.beginPath();this.context.moveTo(point.x,point.y);this.context.lineTo(point.x+.1,point.y+.1);this.context.stroke();this.hasInk=true;
  }
  move(event:PointerEvent){
    if(!this.drawing||!this.context)return;
    event.preventDefault();const point=this.point(event);this.context.lineTo(point.x,point.y);this.context.stroke();
  }
  finish(event:PointerEvent){
    if(!this.drawing)return;
    this.drawing=false;
    const canvas=event.currentTarget as HTMLCanvasElement;
    if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    this.signatureChange.emit(this.hasInk?canvas.toDataURL('image/png'):'');
  }
  clear(){
    const canvas=this.context?.canvas;
    if(canvas&&this.context)this.context.clearRect(0,0,canvas.width,canvas.height);
    this.hasInk=false;this.signatureChange.emit('');
  }
  private point(event:PointerEvent){
    const canvas=event.currentTarget as HTMLCanvasElement;const rect=canvas.getBoundingClientRect();
    return{x:(event.clientX-rect.left)*canvas.width/rect.width,y:(event.clientY-rect.top)*canvas.height/rect.height};
  }
}
