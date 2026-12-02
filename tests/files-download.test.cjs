const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function setup(){let clicks=[],blobs=[],timers=[],w={Blob,Uint8Array,atob,crypto:{randomUUID:()=> 'id'},FileReader:class{readAsDataURL(file){this.result=file.dataURL;this.onload()}},URL:{createObjectURL:b=>{blobs.push(b);return 'blob:test'},revokeObjectURL(){}},setTimeout:f=>timers.push(f),document:{body:{append(){}},createElement:()=>({click(){clicks.push({name:this.download,href:this.href})},remove(){}})}};w.window=w;vm.createContext(w);vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/files.js'),'utf8'),w);return {w,f:w.LocalFiles,clicks,blobs,timers}}
test('download de PDF, DWG e imagem usa os mesmos bytes e nome correto, sem depender de abrir nova aba',async()=>{let {f,clicks,blobs}=setup();for(let [name,type,bytes] of [['projeto.dwg','application/octet-stream',[0,1,255,13]],['pix.pdf','application/pdf',[37,80,68,70]],['imagem.png','image/png',[137,80,78,71]]]){let file={id:'f',name,type,dataURL:'data:'+type+';base64,'+Buffer.from(bytes).toString('base64')};await f.download(file);assert.equal(clicks.at(-1).name,name);assert.deepEqual([...new Uint8Array(await blobs.at(-1).arrayBuffer())],bytes)}assert.equal(clicks.length,3);await assert.rejects(()=>f.download({name:'x',dataURL:'https://exemplo.test'}),/arquivo não pôde/)});
test('download por ID usa carregamento compartilhado e corrige extensão de imagem antiga convertida',async()=>{let {w,f,clicks}=setup();w.LocalFiles.load=async ids=>[{id:ids[0],name:'FILE-id',dataURL:'data:image/jpeg;base64,YQ=='}];await f.download('f',{name:'comprovante.png'});assert.equal(clicks[0].name,'comprovante.jpg')});
test('anexos novos preservam imagem original; catálogo encontra anexos aninhados e fotos sem duplicar',async()=>{let {f}=setup(),image={name:'recibo.png',type:'image/png',size:4,dataURL:'data:image/png;base64,iVBORw=='};let prepared=await f.prepare(image);assert.equal(prepared.dataURL,image.dataURL);assert.equal(prepared.type,'image/png');let s={documents:[{project:'p',name:'Projeto',attachments:[{id:'a',name:'estrutura.dwg'}]}],purchases:[{project:'p',number:'NF-1',attachments:[{id:'b',name:'nota.xml'}]}],laborContracts:[{project:'p',name:'Empreita',measurements:[{number:'M1',attachments:[{id:'c',name:'medicao.pdf'}]}]}],diary:[{project:'q',photos:[{id:'photo',name:'obra.jpg'}]}],receipts:[{project:'p',attachments:[{id:'a',name:'estrutura.dwg'}]}],history:[{before:{attachments:[{id:'old',name:'antigo.pdf'}]}}]};let list=f.catalog(s);assert.equal(list.length,4);assert.equal(list.find(x=>x.id==='a').sources.length,2);assert.equal(list.find(x=>x.id==='c').sources[0].project,'p');assert.equal(f.metadata(s,'old').name,'antigo.pdf');assert.equal(f.refs(s).length,5)});

test('check Fotografar pendências convive com fotos anexadas de uma visita offline',()=>{
 const {f}=setup();
 const photo={id:'foto',name:'obra.jpg'};
 const visit={id:'visit-offline-1',project:'p',photos:true,itemPhotos:{photos:{photos:[photo]}}};
 const state={visitReports:[visit],history:[{before:{...visit,photos:false},after:visit}]};
 assert.deepEqual(Array.from(f.refs(visit)),['foto']);
 assert.deepEqual(Array.from(f.refs(state)),['foto']);
 assert.equal(f.catalog(state)[0].id,'foto');
});


test('IndexedDB bloqueado rejeita a operação e permite tentar novamente sem apagar anexos',async()=>{
 let requests=[],timers=new Map(),n=0;
 let w={indexedDB:{open(){let req={};requests.push(req);return req}},setTimeout(fn){timers.set(++n,fn);return n},clearTimeout(id){timers.delete(id)}};w.window=w;
 vm.createContext(w);vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/files.js'),'utf8'),w);
 const first=w.LocalFiles.load(['foto']);requests[0].onblocked();await assert.rejects(first,/bloqueados/);
 const second=w.LocalFiles.load(['foto']);assert.equal(requests.length,2);
 const timer=[...timers.values()][0];timer();await assert.rejects(second,/30 segundos/);
 let closed=false;requests[0].result={close(){closed=true}};requests[0].onsuccess();assert.equal(closed,true);
});
