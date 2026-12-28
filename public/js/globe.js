'use strict';
// Orthographic projection of Natural Earth land samples onto a draggable sphere.
(() => {
    const canvas = document.getElementById('globe-canvas');
    const ctx = canvas.getContext('2d');
    const rad = Math.PI / 180;
    const locations = { A1: [-100, 40], B3: [-58, -16], C2: [15, 50], D4: [110, 30], E5: [145, -25] };
    let lon = 15, lat = 12, points = [], sectors = [], selected = 'C2', markers = [], drag = null;
    let width = 0, height = 0, radius = 0, cx = 0, cy = 0;
    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    function project(l, b) {
        const d = (l - lon) * rad, p = b * rad, t = lat * rad;
        const x = Math.cos(p) * Math.sin(d);
        const y = Math.cos(t) * Math.sin(p) - Math.sin(t) * Math.cos(p) * Math.cos(d);
        const z = Math.sin(t) * Math.sin(p) + Math.cos(t) * Math.cos(p) * Math.cos(d);
        return [cx + x * radius, cy - y * radius, z];
    }
    function draw() {
        if (!width || !height) return;
        ctx.clearRect(0,0,width,height);
        const g = ctx.createRadialGradient(cx-radius*.32,cy-radius*.4,0,cx,cy,radius);
        g.addColorStop(0,'#163344');g.addColorStop(.8,'#0b202e');g.addColorStop(1,'#08131d');
        ctx.beginPath();ctx.arc(cx,cy,radius,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='#416577';ctx.lineWidth=1;ctx.stroke();
        function gridLine(coords) {
            ctx.beginPath();let prev=false;
            for(const [l,b] of coords){const [x,y,z]=project(l,b);if(z>=0){if(prev)ctx.lineTo(x,y);else ctx.moveTo(x,y);prev=true;}else prev=false;}
            ctx.stroke();
        }
        ctx.strokeStyle='#34556566';ctx.lineWidth=.6;
        for(let l=-180;l<180;l+=30)gridLine(Array.from({length:91},(_,i)=>[l,-90+i*2]));
        for(let b=-60;b<=60;b+=30)gridLine(Array.from({length:181},(_,i)=>[-180+i*2,b]));
        for(const [l,b] of points){const [x,y,z]=project(l,b);if(z<0)continue;ctx.fillStyle=`rgba(92,191,217,${.22+.60*z})`;ctx.beginPath();ctx.arc(x,y,Math.max(.5,radius*.008)*(.65+.35*z),0,Math.PI*2);ctx.fill();}
        markers=[];
        for(const sector of sectors){const pos=locations[sector.id];if(!pos)continue;const [x,y,z]=project(...pos);if(z<0.04)continue;const color=sector.status==='THREAT'?'#f27379':'#62c9e8';const r=11;markers.push({x,y,id:sector.id});ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle='#101e29';ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.stroke();if(sector.id===selected){ctx.beginPath();ctx.arc(x,y,r+4,0,Math.PI*2);ctx.strokeStyle='#edf6fa';ctx.lineWidth=1;ctx.stroke();}ctx.fillStyle=color;ctx.font='600 10px Segoe UI, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(sector.id,x,y+.5);}
    }
    function resize(){const rect=canvas.getBoundingClientRect();width=rect.width;height=rect.height;if(!width||!height)return;const dpr=Math.min(window.devicePixelRatio||1,2);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);cx=width/2;cy=height/2;radius=Math.min(width,height)*.46;draw();}
    new ResizeObserver(resize).observe(canvas);
    function rotate(delta){lon+=delta;draw();}
    document.getElementById('rotate-west').onclick=()=>rotate(-30);
    document.getElementById('rotate-east').onclick=()=>rotate(30);
    document.getElementById('globe-reset').onclick=()=>{lon=15;lat=12;draw();};
    canvas.addEventListener('pointerdown', e=>{drag={x:e.clientX,y:e.clientY,lon,lat,moved:false};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove', e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;if(drag.moved){lon=drag.lon-dx*.65;lat=clamp(drag.lat+dy*.5,-70,70);draw();}});
    canvas.addEventListener('pointerup', e=>{if(!drag)return;if(!drag.moved){const rect=canvas.getBoundingClientRect();const hit=markers.find(m=>Math.hypot(m.x-e.clientX+rect.left,m.y-e.clientY+rect.top)<17);if(hit)canvas.dispatchEvent(new CustomEvent('sector-select',{detail:hit.id}));}drag=null;});
    canvas.addEventListener('pointercancel',()=>{drag=null;});
    window.sentinelGlobe={update(next,id){sectors=next;selected=id;draw();},focus(id){if(locations[id]){lon=locations[id][0];lat=clamp(locations[id][1]*.6,-55,55);draw();}}};
    fetch('/assets/land-points.json').then(r=>{if(!r.ok)throw Error('Land data unavailable');return r.json();}).then(data=>{points=data;draw();}).catch(()=>{document.querySelector('.map-hint').textContent='Land data unavailable · Sector controls remain active';});
})();
