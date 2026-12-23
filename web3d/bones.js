// A player's joints, worked out only when they have moved. Posing one man asks for the places of his joints a dozen times a frame, and three.js
// answers by working out all sixty-odd of them again each time. Here a joint remembers what it was worked out from: if neither it nor
// anything above it has moved since, its last answer still stands. The answers are the same numbers, only sooner (tests/bones.mjs checks that).
import * as THREE from 'three';
const T='_bq';
function local(n){const c=n[T],p=n.position,q=n.quaternion,s=n.scale;if(c[0]===p.x&&c[1]===p.y&&c[2]===p.z&&c[3]===q._x&&c[4]===q._y&&c[5]===q._z&&c[6]===q._w&&c[7]===s.x&&c[8]===s.y&&c[9]===s.z)return false;
 c[0]=p.x;c[1]=p.y;c[2]=p.z;c[3]=q._x;c[4]=q._y;c[5]=q._z;c[6]=q._w;c[7]=s.x;c[8]=s.y;c[9]=s.z;n.matrix.compose(p,q,s);return true}
// this joint alone, its parent being right already
function own(n){const P=n.parent,moved=local(n);if(P&&P[T]){if(moved||n._pv!==P._wv){n.matrixWorld.multiplyMatrices(P.matrixWorld,n.matrix);n._pv=P._wv;n._wv++}}
 else{if(P)n.matrixWorld.multiplyMatrices(P.matrixWorld,n.matrix);else n.matrixWorld.copy(n.matrix);const e=n.matrixWorld.elements,o=n._top;for(let i=0;i<16;i++)if(o[i]!==e[i]){for(;i<16;i++)o[i]=e[i];n._wv++;break}}n.matrixWorldNeedsUpdate=false}
let posing=0;
// while a man is being posed only his joints are kept up to date, his fingers when somebody asks for them; the fingers and what he wears follow
// once, when he is drawn
export const pose=on=>{posing+=on?1:-1};
function down(){own(this);const C=this.children;for(let i=0;i<C.length;i++){const c=C[i];if(c[T]){if(!posing||!c._tip)c.updateMatrixWorld()}else if(!posing)c.updateMatrixWorld(true)}}
function up(parents,children){if(parents&&this.parent)this.parent.updateWorldMatrix(true,false);own(this);if(children){const C=this.children;for(let i=0;i<C.length;i++)C[i].updateWorldMatrix(false,true)}}
export function quick(root){root.traverse(n=>{if(n.isMesh||n[T])return;n[T]=new Float64Array(10).fill(NaN);n._pv=-1;n._wv=0;n._tip=/Hand(Thumb|Index|Ring|Pinky)|HandMiddle[2-4]/.test(n.name);n._top=new Float64Array(16).fill(NaN);n.updateMatrixWorld=down;n.updateWorldMatrix=up});
 // the parts of one body hang on the same joints: one skeleton for all of them, worked out and sent to the graphics chip once
 const S=[];root.traverse(n=>{if(!n.isSkinnedMesh)return;const k=n.skeleton,same=S.find(o=>o.bones.length===k.bones.length&&o.bones.every((b,i)=>b===k.bones[i]&&o.boneInverses[i].equals(k.boneInverses[i])));if(same){if(same!==k){k.dispose();n.skeleton=same}}else S.push(k)});return S.length}
