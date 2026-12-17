import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';
const socket = io({ transports: ['websocket','polling'] });
const $ = id => document.getElementById(id);
let scene,camera,renderer,meId=null,roomCode=null,players=new Map(),keys={},yaw=0,pitch=0,hp=100,score=0,locked=false,lastSend=0,lastShot=0;
let move={x:0,z:0},stickActive=false,lookTouch=null,fireHeld=false;
const obstacles=[];
function hint(t){$('hint').textContent=t}
function startGame(result){meId=result.playerId;roomCode=result.code;$('menu').style.display='none';$('game').style.display='block';$('top').style.display='flex';$('controls').style.display='block';$('roomlabel').textContent='КОМНАТА '+roomCode;init3D();applyRoom(result.state);}
$('create').onclick=()=>socket.emit('create-room',{name:$('name').value},r=>r.ok?startGame(r):hint(r.error||'Не удалось создать комнату'));
$('join').onclick=()=>socket.emit('join-room',{name:$('name').value,code:$('code').value},r=>r.ok?startGame(r):hint(r.error||'Не удалось войти'));
socket.on('connect_error',()=>hint('Нет соединения с сервером. Проверь интернет.'));
socket.on('room-state',applyRoom);
socket.on('player-moved',p=>{const obj=players.get(p.id);if(obj){obj.group.position.set(p.x,0,p.z);obj.group.rotation.y=p.yaw;}});
socket.on('notice',t=>$('status').textContent=t);
socket.on('hit-confirm',e=>{if(e.targetId===meId){hp=Math.max(0,hp-e.damage);$('score').textContent=`${hp} HP · ${score} K`;}});
socket.on('shot-effect',e=>{if(e.shooterId!==meId){const end=new THREE.Vector3(e.origin.x,e.origin.y,e.origin.z).add(new THREE.Vector3(e.direction.x,e.direction.y,e.direction.z).multiplyScalar(e.hitId?12:35));const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(e.origin.x,e.origin.y,e.origin.z),end]),new THREE.LineBasicMaterial({color:0xffd27a}));scene.add(line);setTimeout(()=>{scene.remove(line);line.geometry.dispose();line.material.dispose()},90);}});
function applyRoom(state){if(!state)return;for(const p of state.players){if(p.id===meId){hp=p.hp;score=p.score;$('score').textContent=`${hp} HP · ${score} K`;continue;}if(!players.has(p.id))addEnemy(p);else{const o=players.get(p.id);o.group.position.set(p.x,0,p.z);o.group.rotation.y=p.yaw;o.hp=p.hp;}}for(const [id,o] of players){if(!state.players.some(p=>p.id===id)){scene.remove(o.group);players.delete(id);}}}
function mat(color,roughness=0.85){return new THREE.MeshStandardMaterial({color,roughness});}
function box(x,y,z,sx,sy,sz,color,collide=true){const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),mat(color));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;scene.add(m);if(collide)obstacles.push({x,z,hx:sx/2,hz:sz/2});return m;}
function init3D(){scene=new THREE.Scene();scene.background=new THREE.Color(0x9aa8b2);scene.fog=new THREE.Fog(0x9aa8b2,65,125);camera=new THREE.PerspectiveCamera(75,innerWidth/innerHeight,.1,180);camera.position.set(-7,1.7,0);renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;$('game').appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xdce9f2,0x41464a,2));const sun=new THREE.DirectionalLight(0xfff1dc,2.1);sun.position.set(-25,40,20);sun.castShadow=true;scene.add(sun);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(90,70),mat(0x555d5d));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
// Industrial yard, three distinct lanes
box(0,3,-35,90,6,1,0x454d52);box(0,3,35,90,6,1,0x454d52);box(-45,3,0,1,6,70,0x454d52);box(45,3,0,1,6,70,0x454d52);
// Warehouse, left side
box(-27,2,14,24,4,1,0x6a7072);box(-39,2,14,1,4,18,0x6a7072);box(-15,2,14,1,4,18,0x6a7072);box(-27,2,23,24,4,1,0x6a7072);
for(let x=-36;x<=-18;x+=6){box(x,1.2,17,1.4,2.4,3.8,0x9a784e);box(x,1.2,8,1.4,2.4,3.8,0x9a784e);}
// Central containers, deliberately staggered to create sightlines
box(-7,1.3,-4,12,2.6,2.5,0x315e70);box(8,1.3,5,12,2.6,2.5,0x6e4938);box(0,1.3,11,7,2.6,2.5,0x315e70);box(1,1.3,-11,8,2.6,2.5,0x6e4938);
// Factory and raised catwalk
box(27,2,15,19,4,1,0x656c70);box(18,2,15,1,4,16,0x656c70);box(36,2,15,1,4,16,0x656c70);box(27,2,7,19,4,1,0x656c70);
box(27,2.9,19,12,0.35,2,0x9a9fa1,false);for(let z=12;z<=19;z+=1.2)box(20,1.2,z,.25,2.4,.25,0x777e82,false);
// Loading dock and security cover
box(24,1.2,-23,10,2.4,2,0x8c704d);box(34,1.2,-27,5,2.4,3,0x7b5541);box(-29,1.1,-23,4,2.2,3,0x6a7072);
// Outer background buildings
for(let i=0;i<8;i++){const x=-39+i*11;box(x,5,-43,8,10,7,0x687177,false);box(x,5,43,8,10,7,0x687177,false);}
// First-person weapon silhouette
const gun=new THREE.Group();const body=new THREE.Mesh(new THREE.BoxGeometry(.18,.16,.65),mat(0x242a2d));body.position.set(.28,-.22,-.55);gun.add(body);const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.42,8),mat(0x111518));barrel.rotation.x=Math.PI/2;barrel.position.set(.28,-.18,-.99);gun.add(barrel);camera.add(gun);scene.add(camera);
renderer.domElement.addEventListener('click',()=>{if(!isTouch())renderer.domElement.requestPointerLock?.();});document.addEventListener('pointerlockchange',()=>locked=document.pointerLockElement===renderer.domElement);
document.addEventListener('mousemove',e=>{if(locked){yaw-=e.movementX*.0022;pitch=THREE.MathUtils.clamp(pitch-e.movementY*.0022,-1.35,1.35);}});
document.addEventListener('keydown',e=>keys[e.code]=true);document.addEventListener('keyup',e=>keys[e.code]=false);document.addEventListener('mousedown',e=>{if(e.button===0&&(!isTouch()))shoot();});$('fire').addEventListener('pointerdown',e=>{e.preventDefault();shoot();});$('reload').onclick=()=>{hp=Math.min(100,hp);};
$('game').addEventListener('touchstart',e=>{if(e.target.closest('.stick,.fire,.reload'))return;const t=e.changedTouches[0];lookTouch={id:t.identifier,x:t.clientX,y:t.clientY};},{passive:true});$('game').addEventListener('touchmove',e=>{if(!lookTouch)return;for(const t of e.changedTouches){if(t.identifier===lookTouch.id){yaw-=(t.clientX-lookTouch.x)*.006;pitch=THREE.MathUtils.clamp(pitch-(t.clientY-lookTouch.y)*.006,-1.3,1.3);lookTouch.x=t.clientX;lookTouch.y=t.clientY;}}},{passive:true});$('game').addEventListener('touchend',e=>{for(const t of e.changedTouches)if(lookTouch&&t.identifier===lookTouch.id)lookTouch=null;});
const stick=$('stick'),knob=$('knob');stick.addEventListener('pointerdown',e=>{stickActive=true;stick.setPointerCapture(e.pointerId);updateStick(e);});stick.addEventListener('pointermove',e=>{if(stickActive)updateStick(e);});stick.addEventListener('pointerup',resetStick);stick.addEventListener('pointercancel',resetStick);
function updateStick(e){const r=stick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let dx=e.clientX-cx,dy=e.clientY-cy;const max=43,l=Math.hypot(dx,dy);if(l>max){dx=dx/l*max;dy=dy/l*max;}knob.style.transform=`translate(${dx}px,${dy}px)`;move={x:dx/max,z:dy/max};}function resetStick(){stickActive=false;move={x:0,z:0};knob.style.transform='translate(0,0)';}
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});let prev=performance.now();function loop(now){requestAnimationFrame(loop);const dt=Math.min((now-prev)/1000,.04);prev=now;camera.rotation.order='YXZ';camera.rotation.y=yaw;camera.rotation.x=pitch;
let forward=(keys.KeyW?1:0)-(keys.KeyS?1:0)-move.z,right=(keys.KeyD?1:0)-(keys.KeyA?1:0)+move.x;const v=new THREE.Vector3(right,0,-forward);if(v.lengthSq()>1)v.normalize();v.applyAxisAngle(new THREE.Vector3(0,1,0),yaw);const speed=7*dt;const nx=camera.position.x+v.x*speed,nz=camera.position.z+v.z*speed;if(!collides(nx,nz)){camera.position.x=nx;camera.position.z=nz;}if(now-lastSend>40){socket.emit('player-update',{x:camera.position.x,y:camera.position.y,z:camera.position.z,yaw});lastSend=now;}renderer.render(scene,camera);}requestAnimationFrame(loop);
}
function collides(x,z){for(const o of obstacles)if(Math.abs(x-o.x)<o.hx+.42&&Math.abs(z-o.z)<o.hz+.42)return true;return false;}
function addEnemy(p){const group=new THREE.Group();const torso=new THREE.Mesh(new THREE.BoxGeometry(.65,.9,.38),mat(p.color));torso.position.y=1.25;group.add(torso);const head=new THREE.Mesh(new THREE.SphereGeometry(.23,12,10),mat(0xc5a58b));head.position.y=1.9;group.add(head);const legs=new THREE.Mesh(new THREE.BoxGeometry(.48,.65,.3),mat(0x28333b));legs.position.y=.48;group.add(legs);group.position.set(p.x,0,p.z);scene.add(group);players.set(p.id,{group,hp:p.hp});}
function shoot(){const now=performance.now();if(now-lastShot<220)return;lastShot=now;const dir=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion).normalize();socket.emit('shoot',{origin:{x:camera.position.x,y:camera.position.y,z:camera.position.z},direction:{x:dir.x,y:dir.y,z:dir.z}});}
function isTouch(){return matchMedia('(pointer:coarse)').matches;}
