import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url));
const html=read('../index.html').toString('utf8');
const manifest=JSON.parse(read('../manifest.webmanifest'));
function assertPng(path,size){
 const b=read('../'+path);
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(b.readUInt32BE(16),size);assert.equal(b.readUInt32BE(20),size);
}
test('iPhone apple-touch-icon and site branding point to valid square PNG',()=>{
 const path='icons/challenge-v042-180.png';
 assert.match(html,/<link rel="apple-touch-icon" href="icons\/challenge-v042-180\.png" sizes="180x180">/);
 assert.match(html,/<img class="mark" src="icons\/challenge-v042-180\.png"/);
 assertPng(path,180);
});
test('manifest and browser favicon use the selected icon at required sizes',()=>{
 assert.match(html,/<link rel="icon" href="icons\/challenge-v042-192\.png"/);
 for(const size of [192,512]){
  const icon=manifest.icons.find(item=>item.sizes===size+'x'+size);
  assert.ok(icon);assert.equal(icon.type,'image/png');assertPng(icon.src,size);
 }
});
