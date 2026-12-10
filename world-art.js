// Original pixel art for the bakery floor. Sprites are drawn at their native grid size.
window.FactoryArt = (() => {
  const ink = "#503736", cream = "#fff1cf", white = "#fff9e6", rose = "#db5265",
    jam = "#923e50", mint = "#77ad99", pine = "#39695f", brass = "#d3a153",
    gold = "#f4ce79", wood = "#a96e48", shadow = "#65432e36";

  function pen(canvas) {
    const ctx = canvas.getContext("2d");
    const rect = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };
    const oval = (cx, cy, rx, ry, color) => {
      for (let dy = -ry; dy <= ry; dy++) {
        const dx = Math.round(rx * Math.sqrt(1 - dy * dy / ((ry + 0.3) ** 2)));
        rect(cx - dx, cy + dy, dx * 2 + 1, 1, color);
      }
    };
    const poly = (vertices, color) => {
      const ys = vertices.map(p => p[1]);
      for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
        const cross = [];
        vertices.forEach(([ax, ay], index) => {
          const [bx, by] = vertices[(index + 1) % vertices.length];
          const sample = y + 0.5;
          if ((ay <= sample && by > sample) || (by <= sample && ay > sample)) {
            cross.push(ax + (bx - ax) * (sample - ay) / (by - ay));
          }
        });
        cross.sort((a,b) => a-b);
        for (let i=0; i+1<cross.length; i+=2) {
          rect(Math.ceil(cross[i]), y, Math.ceil(cross[i+1])-Math.ceil(cross[i]),1,color);
        }
      }
    };
    const line = (x1,y1,x2,y2,c,w=1) => {
      const steps = Math.max(1,Math.abs(x2-x1),Math.abs(y2-y1));
      for(let i=0;i<=steps;i++) rect(x1+(x2-x1)*i/steps,y1+(y2-y1)*i/steps,w,w,c);
    };
    const box = (x,y,w,h,body,border=ink) => {
      rect(x,y,w,h,border);
      rect(x+1,y+1,w-2,h-2,body);
    };
    return {ctx, rect, oval, poly, line, box};
  }

  function berry(p,x,y,size=1,rich=false) {
    const {ctx,rect,poly} = p;
    ctx.save();ctx.translate(x,y);ctx.scale(size,size);
    poly([[0,2],[2,0],[4,1],[6,0],[8,2],[7,5],[4,8],[2,7]],rich?"#925824":"#9d3948");
    poly([[1,2],[3,1],[6,1],[7,2],[6,5],[4,7],[2,5]],rich?"#ecaa42":"#e75056");
    rect(2,2,2,1,rich?cream:"#ffae83");rect(4,5,1,1,gold);rect(6,3,1,1,gold);
    poly([[0,0],[3,0],[3,-2],[5,-1],[7,-2],[6,1],[3,2]],pine);
    rect(3,-1,1,2,"#87af69");ctx.restore();
  }
  function glint(p,x,y,color=cream) {
    p.rect(x,y-2,1,5,color); p.rect(x-2,y,5,1,color);
  }
  function smallCake(p, v) {
    const {rect, oval, poly} = p;
    const carton = ["#dc4746", "#ca3949", "#d95935", "#bf4143"][v.tier || 0];
    oval(8, 14, 7, 1, shadow);
    poly([[1,7],[4,5],[12,5],[15,7],[13,11],[3,11]], "#893832");
    for (const [x, y, lean] of [[3,3,2], [6,1,0], [9,2,0], [12,3,-2]]) {
      poly([[x,y],[x+2,y],[x+2+lean,10],[x+lean,10]], "#b27535");
      poly([[x,y],[x+1,y],[x+1+lean,9],[x+lean,9]], "#ffd369");
      rect(x, y, 2, 1, "#fff0a0");
    }
    poly([[1,6],[5,8],[11,8],[15,6],[13,14],[11,15],[5,15],[3,14]], ink);
    poly([[2,7],[5,9],[11,9],[14,7],[12,14],[4,14]], carton);
    rect(7, 11, 3, 2, "#ffd773");
  }
  function stripeAwning(p,x,y,w) {
    const {rect,poly}=p;
    poly([[x+4,y],[x+w-5,y],[x+w,y+8],[x,y+8]],ink);
    for(let i=0;i<w-3;i+=7) {
      const color = (i/7)%2 ? cream : rose;
      const left = x+2+i;
      const right = Math.min(x+w-2,left+7);
      if(right<=left) break;
      const topX = edge => x+4+Math.round((edge-x-2)*(w-9)/(w-4));
      poly([[topX(left),y+1],[topX(right),y+1],[right,y+7],[left,y+7]],color);
      rect(left,y+7,right-left,3,(i/7)%2?"#edc89e":jam);
      rect(left+1,y+9,right-left-2,2,(i/7)%2?"#edc89e":jam);
    }
  }
  function shop(p) {
    const {oval,rect,box,poly,line}=p;
    oval(33,53,28,4,shadow);
    box(9,44,4,10,wood);box(52,44,4,10,wood);
    box(8,14,4,27,"#dda267");box(53,14,4,27,"#dda267");
    box(11,14,42,19,"#805847");box(14,17,14,12,"#af8059");box(31,17,19,12,"#896950");
    for (const [x,c] of [[17,mint],[21,cream],[36,rose],[43,gold]]) {
      box(x,22,4,5,c);rect(x+1,20,2,2,"#dbc698");
    }
    stripeAwning(p,3,6,60);
    box(8,35,49,15,mint);rect(11,38,43,9,"#47867c");
    box(5,32,55,6,"#b87950");rect(7,33,51,2,"#f5c282");
    // A brass upward arrow set into the counter is recognizable at map scale.
    box(24,36,17,13,cream,"#815142");
    poly([[27,42],[32,37],[38,42],[35,42],[35,46],[30,46],[30,42]],rose);
    line(14,39,14,46,"#91baa3");line(49,39,49,46,"#91baa3");
    box(15,27,5,5,cream);rect(15,26,5,2,"#bf684e");
    box(44,26,9,6,"#628d82");rect(45,27,6,2,gold);
  }
  function toilet(p,v) {
    const {oval,box,rect,poly}=p;
    oval(23,39,18,4,shadow);
    box(9,5,25,11,"#c0d0bf");rect(10,6,22,5,white);
    box(8,3,27,5,"#f3edc9");rect(10,4,22,1,white);
    rect(27,8,4,2,brass);
    poly([[15,24],[31,24],[29,34],[32,37],[31,39],[13,39],[13,36],[16,34]],"#665d50");
    poly([[17,25],[29,25],[27,34],[30,37],[15,37],[18,33]],"#b2c5b7");
    oval(22,24,15,10,"#64685c");oval(22,23,14,9,"#d2d7c3");
    oval(22,20,15,10,"#8a9180");oval(22,19,15,9,white);
    oval(22,19,10,6,"#597b77");oval(22,20,9,4,"#86c6bc");
    rect(16,19,6,1,"#ceeade");rect(20,21,6,1,"#b4e2d0");
    if(v.tier>0) {
      box(32,12,8,17,"#558782");box(34,9,5,6,brass);
      oval(36,18,3,3,cream);rect(35,17,2,2,jam);rect(38,25,3,8,pine);
    }
  }
  function tool(p,kind,x,y,v) {
    const {ctx,rect,oval,line,box,poly}=p;
    ctx.save();ctx.translate(x,y);
    if(kind==="shovel"||kind==="dualShovel") {
      line(-1,4,5,-5,ink,2);line(0,4,5,-4,wood);
      poly([[3,-5],[5,-9],[10,-5],[7,-2],[5,-2]],pine);
      poly([[4,-5],[6,-8],[9,-5],[7,-3]],"#bbd9c4");
    }else if(kind==="bucket") {
      box(-2,-4,9,4,"#e3cfa9");poly([[-3,-2],[7,-2],[6,6],[-1,6]],ink);
      poly([[-2,-1],[6,-1],[5,5],[0,5]],v.tier>0?"#a8c6bc":"#ba8251");
      rect(-1,0,6,1,v.tier>0?white:gold);rect(0,3,5,1,v.tier>0?pine:"#895c3e");
    }else if(kind==="net"){
      line(-1,4,5,-4,ink,2);oval(7,-7,5,5,pine);oval(7,-7,4,4,"#c4debf");
      line(4,-9,10,-4,"#79a38e");line(3,-7,8,-3,"#79a38e");line(5,-3,10,-9,white);
    }else if(kind==="vacuum"||kind==="blackHole") {
      box(-1,-2,7,6,kind==="vacuum"?mint:"#9570ae");
      line(3,0,8,-6,ink,3);oval(9,-6,4,3,kind==="vacuum"?pine:"#6d456f");
      oval(9,-6,2,2,kind==="vacuum"?"#638f83":"#302236");rect(0,-1,3,1,gold);
    }
    ctx.restore();
  }
  function person(p,v,maid=false) {
    const {ctx,rect,poly,oval,box}=p;
    const dir=v.direction||"down", back=["up","n","north"].includes(dir);
    const left=["left","w","west"].includes(dir), side=left||["right","e","east"].includes(dir);
    const bob=v.walking && v.frame%2 ? -1 : 0;
    if(!v.riding)oval(22,41,11,3,shadow);
    ctx.save();ctx.translate(0,bob);
    if(left){ctx.translate(44,0);ctx.scale(-1,1);}
    const feet = v.walking ? v.frame%2 : 0;
    const shoeColor=v.jet?rose:v.skates?pine:ink;
    if(!v.riding) {
      box(15,35+feet,6,5,shoeColor);box(23,36-feet,6,5,shoeColor);
      rect(15,39+feet,5,1,v.skates?brass:"#8c6250");rect(24,40-feet,6,1,v.skates?brass:"#8c6250");
      if(v.jet){rect(12,38,3,2,brass);}
      if(v.boosting){rect(8,38,6,2,gold);rect(9,39,3,1,rose);}
    }
    poly([[16,22],[27,22],[31,26],[31,30],[28,31],[30,36],[14,36],[14,30],[11,29],[12,25]],ink);
    poly([[16,23],[27,23],[29,26],[28,30],[27,31],[28,34],[15,34],[17,28],[13,28],[14,25]],v.nurse?"#a8c6c1":maid?"#716783":"#517f78");
    rect(12,28,4,4,ink);rect(13,28,3,3,"#f1ac80");rect(29,27,3,4,ink);rect(29,27,2,3,"#ffd09b");
    if(!back) {
      poly([[18,24],[20,25],[24,25],[26,23],[25,29],[27,33],[16,33],[18,29]],cream);
      rect(18,31,7,2,white);rect(21,27,3,2,"#d5a77f");
    }else{rect(17,29,10,2,cream);rect(21,31,2,2,white);}
    poly([[13,12],[16,9],[26,9],[30,13],[31,20],[27,24],[18,24],[13,20]],ink);
    poly([[14,14],[18,11],[26,12],[29,14],[29,20],[26,22],[18,22],[15,19]],back?"#ba7755":"#ffd09d");
    rect(14,13,4,6,"#9a654c");
    if(!back) {
      rect(17,13,10,2,"#b7724f");rect(18,14,3,2,"#ae6248");rect(27,14,2,2,"#b47050");
      rect(side?26:19,17,2,2,ink);if(!side)rect(26,17,2,2,ink);
      if (v.feeding && side) {
        rect(26,19,4,3,"#6e3d3b");rect(26,22,3,1,"#e1987c");
      } else {
        rect(side?26:17,19,v.active?3:2,v.active?2:1,"#ec9580");rect(24,21,2,1,"#c78365");
      }
    }else{rect(17,16,2,4,"#d99767");rect(23,17,2,3,"#a76b4e");}
    if(v.nurse) {
      box(14,5,16,9,white);
      rect(15,12,14,2,"#b5ccc8");
      rect(21,6,2,6,rose);rect(19,8,6,2,rose);
      if(v.active) {
        box(31,26,6,9,cream);rect(32,29,4,4,rose);rect(32,25,4,2,pine);
      }
    }else if(maid) {
      poly([[11,13],[12,8],[16,7],[17,5],[23,6],[25,5],[29,8],[30,12]],ink);
      rect(13,9,16,3,cream);rect(16,7,3,3,white);rect(21,7,3,3,white);rect(26,8,2,3,white);
      oval(12,18,3,4,"#756078");
    }else{
      poly([[12,12],[10,10],[10,7],[12,5],[16,5],[18,2],[24,2],[27,5],[30,5],[32,7],[32,10],[29,12],[29,14],[13,14]],ink);
      poly([[13,11],[11,9],[12,7],[17,7],[19,4],[24,4],[26,7],[30,7],[30,10],[27,11],[27,13],[14,13]],white);
      rect(14,12,14,2,"#d8c6af");rect(13,14,16,2,rose);rect(23,15,6,1,jam);
      rect(13,23,15,2,rose);poly([[17,24],[22,25],[19,28]],jam);
    }
    if(v.riding) {
      poly([[17,32],[29,31],[33,34],[32,40],[27,40],[27,36],[19,36]],ink);
      poly([[20,33],[29,32],[31,34],[30,37],[28,37],[28,35],[20,35]],"#517f78");
      rect(28,38,5,2,"#8c6250");
    } else if(v.tool && v.tool!=="hand") {
      tool(p,v.tool,30,27,v);
      if(v.tool==="dualShovel"){ctx.save();ctx.translate(14,28);ctx.scale(-1,1);tool(p,"shovel",0,0,v);ctx.restore();}
    }
    ctx.restore();
  }
  function compressor(p,v) {
    const {rect,box,oval,poly,line}=p;
    oval(27,45,24,4,shadow);
    box(6,37,41,9,"#7f7970");box(8,44,5,3,ink);box(40,44,5,3,ink);
    box(9,19,35,23,mint);rect(10,21,32,2,"#b5d3b6");
    box(12,25,18,14,pine);box(14,27,14,9,"#d1a888");
    rect(15,27,12,2,"#e8c99e");rect(15,33,12,2,rose);rect(17,30,7,2,cream);
    oval(36,28,4,4,ink);oval(36,28,3,3,cream);line(36,29,37,26,jam);
    box(33,34,7,3,v.active?gold:"#e2956d");
    poly([[8,5],[36,5],[36,10],[28,17],[28,20],[17,20],[17,17],[8,11]],ink);
    poly([[10,7],[34,7],[34,10],[26,16],[26,18],[19,18],[19,16],[10,10]],"#9db7a5");
    oval(22,7,14,3,pine);oval(22,7,12,2,"#715749");oval(21,6,6,2,"#cf8d63");
    rect(38,13,7,3,ink);box(42,12,5,15,brass);box(41,10,7,4,"#9f7052");
    rect(46,27,4,7,ink);box(44,32,9,4,brass);
    if(v.active) glint(p,47,7,gold);
  }
  function tonic(p) {
    const {rect,box,poly}=p;
    poly([[16,10],[24,10],[24,19],[32,27],[32,30],[29,32],[12,32],[9,29],[10,26],[16,18]],pine);
    poly([[18,11],[22,11],[22,20],[29,27],[30,29],[28,30],[13,30],[11,28],[18,20]],"#d5ede0");
    poly([[15,24],[25,24],[29,28],[28,30],[14,30],[12,28]],"#d9667a");
    box(15,8,11,4,"#f1d29a");box(16,6,9,3,"#a36d50");rect(17,21,2,4,white);
    glint(p,29,14,gold);
  }
  function rocker(p,v) {
    const {rect,box,oval,poly,line}=p;
    oval(26,41,21,3,shadow);
    const body=[rose,"#da9256","#75a799","#9190be"][Math.min(v.tier||0,3)];
    poly([[5,34],[13,37],[34,37],[43,32],[45,34],[37,40],[14,41],[4,37]],ink);
    poly([[6,35],[14,38],[35,38],[43,34],[43,35],[36,39],[14,40],[6,37]],gold);
    if (v.tier === 3) {
      box(31,8,12,16,"#d4dce6");rect(33,10,7,2,white);rect(36,15,4,2,brass);
      box(20,27,13,9,body);
      poly([[8,21],[34,21],[36,25],[31,31],[17,33],[10,28]],ink);
      poly([[10,23],[33,23],[34,25],[30,29],[17,31],[12,27]],"#e6dccd");
      oval(22,22,14,5,ink);oval(22,22,12,4,white);oval(22,22,8,2,"#9dbeb6");
      if (v.active) glint(p,8,16);
      return;
    }
    box(14,29,4,9,wood);box(32,27,4,11,wood);
    poly([[6,23],[9,18],[19,20],[29,19],[32,12],[32,6],[36,8],[39,5],[40,11],[46,14],[46,18],[41,19],[37,17],[35,27],[30,31],[15,31],[10,27],[5,30]],ink);
    poly([[8,23],[10,20],[17,22],[30,21],[34,13],[34,9],[37,11],[39,8],[39,12],[44,15],[44,17],[40,17],[36,15],[33,26],[29,29],[16,29],[11,25],[8,27]],body);
    rect(17,20,11,4,cream);rect(19,22,6,4,gold);rect(39,12,2,2,ink);
    line(32,12,29,19,gold,2);rect(42,16,2,1,cream);if(v.active)glint(p,12,14);
  }
  function gasTank(p) {
    const {rect,box,oval}=p;
    oval(17,39,12,3,shadow);box(9,34,3,5,ink);box(22,34,3,5,ink);
    box(5,13,24,22,pine);oval(17,34,11,3,pine);rect(7,14,20,20,mint);oval(17,33,9,2,mint);
    oval(17,13,12,5,pine);oval(17,12,10,4,"#a7c7ae");
    box(14,5,7,7,brass);box(12,4,11,3,rose);
    rect(7,20,20,2,"#597e70");rect(7,30,20,2,"#597e70");rect(9,16,2,3,"#d4dfbd");
    oval(18,23,4,4,ink);oval(18,23,3,3,cream);rect(18,22,2,1,jam);
  }
  function driver(p,v) {
    const {rect,box,oval,poly,line}=p;
    oval(28,38,25,3,shadow);
    const body=[rose,mint,"#e5ab59","#799abc","#a483ad"][Math.min(v.tier||0,4)];
    if(v.tier===1) {
      box(17,29,32,8,ink);box(20,31,26,4,"#9d8768");
      for(let x=22;x<45;x+=5)rect(x,31,2,3,"#665a4d");
      box(24,23,23,7,"#d4a84e");box(31,13,14,12,"#e6b45e");box(33,15,9,7,"#b5cec0");
      line(24,24,16,10,ink,4);line(24,23,16,11,gold,2);
      line(16,10,7,23,ink,3);line(16,11,8,22,brass,2);
      poly([[3,22],[10,22],[11,28],[7,31],[2,31],[0,29],[5,28]],"#856957");
      oval(17,12,2,2,ink);oval(17,12,1,1,gold);return;
    }
    box(4,17,29,16,body);rect(6,18,25,3,cream);
    for(let i=8;i<30;i+=6) rect(i,22,1,8,"#8c6856");
    for(const x of [6,17]) {box(x,12,10,6,"#d7a163");rect(x+1,13,8,1,cream);}
    poly([[32,14],[43,14],[49,22],[51,23],[51,33],[31,33]],ink);
    poly([[34,16],[42,16],[47,22],[49,24],[49,31],[33,31]],body);
    poly([[35,17],[41,17],[45,22],[35,22]],"#d6e5d6");
    rect(36,25,4,1,ink);box(48,26,4,4,gold);
    for(const x of [12,40]){oval(x,33,5,5,ink);oval(x,33,3,3,"#776454");oval(x,33,1,1,cream);}
    if(v.tier>2) {
      box(4,9,27,11,"#c1976e");rect(5,10,25,2,cream);
      for(let x=9;x<30;x+=5)rect(x,12,1,7,"#a27b5e");
      if(v.tier===4){
        box(0,7,26,4,"#9984a7");box(8,3,15,4,cream);rect(14,3,2,4,brass);
        rect(46,8,2,11,ink);poly([[47,8],[54,8],[51,11],[47,11]],rose);
      }
    }
  }
  function toolMaid(p,v) {
    const {ctx,rect,oval,poly}=p;
    ctx.save();ctx.translate(2,-1);person(p,v,true);ctx.restore();
    oval(36,37,7,2,shadow);poly([[27,29],[43,29],[41,34],[29,34]],"#825d52");
    rect(28,30,14,2,gold);rect(29,27,12,2,white);
    if(v.active){rect(30,25,9,3,"#dd9b73");rect(30,24,9,2,cream);berry(p,32,21,.58);}
  }
  function techMaid(p) {
    person(p,{},true);
    const {rect,box}=p;
    box(14,15,17,6,"#4d8494");
    rect(16,16,5,1,"#bde6e7");rect(23,16,5,1,"#bde6e7");
    rect(21,17,2,3,ink);
    box(30,26,10,12,"#9086b7");
    rect(32,28,6,6,"#285663");
    rect(33,29,4,1,mint);rect(33,31,3,1,gold);
  }
  const sizes={smallCake:[16,16],shop:[66,59],toilet:[46,44],player:[44,45],compressor:[55,50],
    rock:[50,45],tonic:[43,44],gas:[34,43],driver:[54,43],toolStock:[48,45],
    nurse:[44,45],techMaid:[44,45],vacuum:[32,32],blackHole:[32,32],skates:[34,33]};
  function draw(canvas,kind,v) {
    const p=pen(canvas);
    p.ctx.clearRect(0,0,canvas.width,canvas.height);
    switch(kind) {
      case "player": person(p,v);break;
      case "smallCake": smallCake(p,v);break;
      case "shop": shop(p);break;
      case "toilet": toilet(p,v);break;
      case "tonic": tonic(p);break;
      case "compressor": compressor(p,v);break;
      case "rock": rocker(p,v);break;
      case "gas": gasTank(p);break;
      case "driver": driver(p,v);break;
      case "toolStock": toolMaid(p,v);break;
      case "nurse": person(p,{...v,nurse:true},true);break;
      case "techMaid": techMaid(p);break;
      case "skates": p.box(7,12,13,11,rose);p.box(6,22,21,4,cream);p.oval(10,27,3,3,ink);p.oval(23,27,3,3,ink);break;
      case "vacuum": case "blackHole": tool(p,kind,12,18,v);break;
    }
  }
  function update(canvas,kind,v={}) {
    const size=sizes[kind];if(!size)return;
    const key=[kind,v.tool,v.direction,v.walking?Number(v.frame)%2:"",v.tier,!!v.active,!!v.skates,!!v.jet,!!v.boosting,!!v.feeding,!!v.riding].join("/");
    if(canvas.dataset.artKey===key)return;
    if(canvas.width!==size[0]||canvas.height!==size[1]){canvas.width=size[0];canvas.height=size[1];}
    draw(canvas,kind,v);canvas.dataset.artKey=key;
  }
  function create(kind, appearance) {
    const canvas=document.createElement("canvas");
    canvas.className="factory-sprite";canvas.setAttribute("aria-hidden","true");update(canvas,kind,appearance);return canvas;
  }
  function backdrop(section) {
    const main = section === 0;
    const canvas=document.createElement("canvas");
    canvas.width=500;canvas.height=300;canvas.className="factory-backdrop";
    canvas.setAttribute("aria-hidden","true");
    const p=pen(canvas);
    const {ctx,rect,box,oval,line,poly}=p;
    // Patisserie floor: butter-colored octagonal tiles with tiny terracotta inlays.
    rect(0,0,500,300,"#c1a17f");
    const tiles=["#edcc9f","#edcca1","#edcba0","#eac79a","#eed0a6"];
    for(let row=0;row<12;row++) {
      const offset = section * 500;
      const firstCol = Math.floor(offset / 27);
      for(let col=firstCol;col<firstCol+21;col++) {
        const x=col*27-6-offset,y=row*24+15;
        const color=tiles[Math.abs(col*col+row*3+row*col)%tiles.length];
        poly([[x+2,y],[x+24,y],[x+26,y+2],[x+26,y+21],[x+24,y+23],[x+2,y+23],[x,y+21],[x,y+2]],color);
        rect(x+2,y,23,1,"#f5d9b2");rect(x,y+3,1,18,"#f2d5ad");
        rect(x+2,y+22,23,1,"#dfbd92");
        poly([[x-1,y-2],[x+1,y],[x-1,y+2],[x-3,y]],"#b49372");
        if((row*7+col*13)%6===1){rect(x+15,y+16,3,1,"#e1bd93");rect(x+19,y+15,1,1,"#f4d7b0");}
      }
    }
    if (main) {
      // The upgrade shop stands on a short plank stage, the WC on glazed teal tile.
      box(351,83,84,21,"#a77b54","#966e51");
      for(let i=0;i<10;i++){rect(352+i*8,84,7,18,i%2?"#cb9b67":"#d6a977");rect(353+i*8,86,1,2,"#986f50");}
      rect(351,101,84,2,"#805b48");rect(351,100,84,1,"#ebbc80");
      box(368,206,64,22,"#6e9584","#8c9275");
      for(let y=207;y<227;y+=6)for(let x=369;x<430;x+=8)rect(x,y,7,5,(x+y)%4?"#afc6ab":"#c3d2b2");
      rect(367,227,66,2,"#baac87");rect(371,228,58,1,"#dfc99e");
      const x = 490;
      rect(x,28,5,251,"#9d7160");rect(x+1,28,3,251,"#c48f74");
      for(let y=37;y<279;y+=12) rect(x+1,y,3,2,"#f0c797");
    }
    const floorWidth = main ? 490 : 500;
    rect(0,273,floorWidth,2,"#bf9474");rect(0,276,floorWidth,1,"#f4d5a5");
    function drain(x,y) {
      box(x,y,13,7,"#b09474","#ae8f71");
      rect(x+1,y+1,11,1,"#dbbd94");
      for(let i=2;i<12;i+=3)rect(x+i,y+2,1,3,"#866f5b");
    }
    if (main) { drain(455,194);drain(39,225); }
    // The back wall is seen above the floor, in the same 3/4 overhead projection as the sprites.
    rect(0,0,500,35,"#c39e7a");
    for(let row=0;row<3;row++)for(let col=-1;col<24;col++){
      const x=col*24+(row%2)*12,y=2+row*8;
      rect(x,y,23,7,row%2?"#eacda9":"#f0d7b7");
      rect(x+1,y,22,1,"#f7e0bf");
    }
    rect(0,23,500,10,"#6e5046");
    for(let x=0;x<500;x+=9){rect(x+1,24,7,7,"#a66e54");rect(x+2,25,5,5,"#b58262");}
    rect(0,22,500,2,"#b27b5e");rect(0,32,500,3,"#805a4a");
    rect(0,35,500,2,"#b18d72");rect(0,37,500,1,"#d9b78c");
    rect(0,0,500,3,"#705347");rect(0,3,500,1,"#bc8c68");
    function windowPane(x,w) {
      box(x,5,w,21,"#9e7d61","#795e4e");box(x+2,7,w-4,15,"#75a69a","#ae8e70");
      const pane=Math.floor((w-6)/3);
      for(let i=0;i<3;i++){
        const a=x+3+i*pane;
        rect(a,8,pane-2,12,"#9bc7ba");rect(a,15,pane-2,5,"#bcd8c4");
        poly([[a+2,19],[a+7,10],[a+9,10],[a+4,19]],"#d9e5d1");
        if(i>0)rect(a-2,7,2,15,"#9a805e");
      }
      rect(x+2,13,w-4,1,"#a6a689");rect(x-2,23,w+4,3,"#996c50");rect(x-2,22,w+4,2,"#e6bb86");
    }
    windowPane(84,58);windowPane(349,58);
    if (main) {
      function shelf(x,y,w) {
        box(x,y,w,3,"#b1805e");rect(x+2,y+3,3,3,"#87634f");rect(x+w-6,y+3,3,3,"#87634f");
      }
      function jar(x,y,color) {
        box(x,y+2,6,6,color,"#886855");rect(x+1,y+4,4,2,"#f4dbad");
        rect(x+1,y+1,4,2,"#a48060");rect(x+2,y+3,1,1,white);
      }
      shelf(20,19,27);jar(22,11,mint);jar(30,11,rose);jar(38,11,gold);
      shelf(446,19,29);
      for(let i=0;i<3;i++){oval(451+i*8,17,4,2,"#b28054");oval(451+i*8,16,4,2,"#e0ad6b");rect(450+i*8,15,2,1,cream);}
      // The bakery crest and its copper ventilation grilles distinguish the main hall.
      for(const x of [214,260]) {
        box(x,7,16,16,"#a97b5e","#81624e");
        for(let i=0;i<4;i++){rect(x+2,10+i*3,12,1,"#795f53");rect(x+2,9+i*3,12,1,"#cd9c70");}
      }
      oval(245,14,12,11,"#77554c");oval(245,13,11,10,"#d6a86c");oval(245,13,9,8,"#f4d5a5");
      berry(p,241,10,1.1);rect(239,24,13,2,"#98694e");
    }
    function sconce(x) {
      box(x-3,6,6,11,"#927459");rect(x-5,15,10,2,"#74584b");
      poly([[x-6,13],[x-4,9],[x-1,8],[x-1,6],[x+1,6],[x+1,8],[x+4,9],[x+6,13]],"#997452");
      rect(x-5,13,10,2,gold);rect(x-3,15,6,2,"#fff1c1");
    }
    [61,167,318,430].forEach(sconce);
    function beam(x) {
      rect(x,0,7,36,"#805945");rect(x+1,1,4,32,"#b78562");rect(x+2,2,1,30,"#ce9e71");
      box(x-1,1,9,4,"#976e53");box(x-1,29,9,6,"#a37755");
    }
    (main ? [185,300,488] : [185,300]).forEach(beam);
    function pottery(x,y) {
      oval(x,y+1,6,2,shadow);poly([[x-5,y-7],[x+5,y-7],[x+4,y],[x-3,y]],"#8b604b");
      rect(x-4,y-6,7,5,"#c77f5d");rect(x-5,y-8,10,2,"#df9875");
      poly([[x,y-8],[x-6,y-9],[x-7,y-14],[x-3,y-14],[x,y-12],[x-2,y-17],[x+1,y-19],[x+4,y-15],[x+3,y-12],[x+6,y-15],[x+8,y-13],[x+6,y-9]],"#547559");
      rect(x-5,y-13,2,2,"#839d6e");rect(x+1,y-16,2,4,"#92a875");rect(x+4,y-11,2,1,"#839d6e");
    }
    if (main) { pottery(479,45);pottery(478,271); }
    function flourBag(x,y) {
      oval(x,y+1,7,2,shadow);
      poly([[x-5,y-1],[x-6,y-5],[x-4,y-9],[x-2,y-11],[x-4,y-14],[x+3,y-14],[x+2,y-11],[x+5,y-8],[x+6,y-2],[x+4,y]],"#96724e");
      poly([[x-4,y-2],[x-5,y-5],[x-1,y-10],[x+1,y-10],[x+4,y-7],[x+4,y-2]],"#e1bb83");
      rect(x-2,y-11,4,1,"#804f43");rect(x-3,y-6,5,3,"#f5d6a0");rect(x-1,y-6,1,3,"#bd8e57");
    }
    if (main) {
      flourBag(36,272);flourBag(46,273);
      box(451,264,15,12,"#b58459","#916e50");rect(453,266,11,2,"#d5a575");
      line(452,273,463,265,"#996d4e",2);
      // A woven cocoa-and-rose runner marks the near edge of the room.
      box(213,268,72,8,"#a86d5f","#b69373");rect(214,269,70,1,"#d1a283");rect(214,274,70,1,"#d1a283");
      for(let x=217;x<282;x+=8)poly([[x,272],[x+2,270],[x+5,272],[x+2,274]],"#deba90");
    }
    // Front lip reads as the cutaway wall of a single room.
    rect(0,279,500,21,"#826151");rect(0,279,500,3,"#d5a67c");rect(0,282,500,2,"#edc39a");
    for(let x=0;x<500;x+=25){box(x,286,24,13,"#a17965","#916b59");rect(x+2,288,20,1,"#b18a70");}
    rect(0,298,500,2,"#654d45");
    // Small fluted posts at the corners echo the outlines on the stations.
    if (main) {box(487,275,12,24,"#a7775b");rect(489,277,8,2,"#edb68a");rect(489,283,3,13,"#c59877");}
    // Sunlight is confined to the wall edge so it never obscures play objects.
    ctx.save();ctx.globalAlpha=.13;
    for(const x of [88,215,353]) {
      for(let i=0;i<3;i++)poly([[x+i*16,38],[x+i*16+12,38],[x+i*16-7,59],[x+i*16-19,59]],"#fff2d5");
    }
    ctx.restore();
    return canvas;
  }
  return {create,update,backdrop};
})();
