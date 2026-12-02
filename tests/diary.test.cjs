const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),Adapter=require('../dist/diary-adapter.js');
function fixture(){let c={console,Date,Intl};c.window=c;vm.createContext(c);for(let name of ['data.js','domain.js','manager.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',name),'utf8'),c);let state=c.Obras.clone(c.OBRAS_SEED),stored=new Map();let files={load:async ids=>ids.map(id=>{if(!stored.has(id))throw Error('Anexo ausente');return stored.get(id)}),put:async all=>{for(let f of all)stored.set(f.id,f)},prepare:async()=>({id:'photo',name:'foto.jpg',type:'image/jpeg',dataURL:'data:image/jpeg;base64,/9g=',width:800,height:600})};let bridge=Adapter.create({getState:()=>state,persist:s=>state=s,files,domain:c.Obras,manager:c.EngefexManager});return {bridge,get state(){return state},set state(s){state=s},stored,c}}
const work={name:'Obra teste',client:'Cliente',address:'Local',technical:'Engenheiro',crea:'123',company:'Engefex'};
function report(workId){return {workId,date:'2026-10-17',number:'001',morning:'Sol',afternoon:'Nublado',crew:[{role:'Montador',qty:'2',company:'Engefex',hours:'08:00'}],activities:'Montagem',equipment:['Munck'],other:'Ferramentas',observations:'Ocorrência',photos:[],author:'Autor',engineer:'Engenheiro',inspector:'Fiscal'}}
test('diário completo usa as mesmas obras e preserva campos do planejamento',async()=>{let f=fixture(),w=await f.bridge.save({kind:'work',data:work});f.state.projects[0].value=1000;let updated=await f.bridge.save({kind:'work',id:w.id,revision:w.revision,data:{...work,name:'Editada'}});assert.equal(f.state.projects.length,1);assert.equal(f.state.projects[0].value,1000);assert.equal(updated.data.name,'Editada');assert.ok(f.state.history.length>=2)});
test('salvar, visualizar, editar e excluir diário preserva efetivo e fotos',async()=>{let f=fixture(),w=await f.bridge.save({kind:'work',data:work}),p=await f.bridge.upload({});let data={...report(w.id),photos:[{id:p.id,width:800,height:600,caption:'Vista geral'}]},r=await f.bridge.save({kind:'report',data});assert.equal(f.state.diary.length,1);assert.equal(f.state.diary[0].staff[0].quantity,'2');assert.equal(f.state.diary[0].photos[0].caption,'Vista geral');let rows=await f.bridge.list();assert.equal(rows.find(x=>x.kind==='report').data.photos[0].width,800);r=await f.bridge.save({kind:'report',id:r.id,revision:r.revision,data:{...data,activities:'Alterada'}});assert.equal(f.state.diary.length,1);assert.equal(f.state.diary[0].description,'Alterada');await f.bridge.remove('report',r.id,r.revision);assert.equal(f.state.diary.length,0)});
test('revisão antiga é rejeitada sem sobrescrever o registro',async()=>{let f=fixture(),w=await f.bridge.save({kind:'work',data:work});await f.bridge.save({kind:'work',id:w.id,revision:w.revision,data:{...work,name:'Atual'}});await assert.rejects(f.bridge.save({kind:'work',id:w.id,revision:w.revision,data:{...work,name:'Antiga'}}),/mudou/);assert.equal(f.state.projects[0].name,'Atual')});
test('editar diário no módulo completo mantém avanço lançado no gerenciador',async()=>{let f=fixture(),w=await f.bridge.save({kind:'work',data:work});f.state.stages=[{...f.c.EngefexManager.defaults('stages',w.id),id:'et',name:'Etapa'}];f.state.activities=[{...f.c.EngefexManager.defaults('activities',w.id),id:'at',stage:'et',name:'Serviço',quantity:10,sale:100,executed:2}];f.state.diary=[{id:'dr',project:w.id,date:'2026-10-17',number:'1',description:'Execução',activity:'at',quantity:2,hours:4,photos:[]}];let row=(await f.bridge.list()).find(x=>x.kind==='report');await f.bridge.save({kind:'report',id:row.id,revision:row.revision,data:{...row.data,observations:'Conferida'}});assert.equal(f.state.activities[0].executed,2);assert.equal(f.state.diary[0].quantity,2);assert.equal(f.state.diary[0].hours,4)});
test('diário completo preserva atividades em branco e separa os campos do modelo',async()=>{let f=fixture(),w=await f.bridge.save({kind:'work',data:work});let data={...report(w.id),activities:'',crew:[],equipment:[],other:''};let row=await f.bridge.save({kind:'report',data});assert.equal(row.data.activities,'');assert.equal(f.state.diary[0].description,'');assert.equal(row.data.morning,'Sol');assert.equal(row.data.observations,'Ocorrência')});
test('histórico carrega dez resumos por página e busca no acervo inteiro sem abrir fotos',async()=>{
 const f=fixture();
 f.state.projects=[{id:'work',name:'Obra teste'}];
 f.state.diary=Array.from({length:23},(_,i)=>({
  id:'r'+(i+1),project:'work',number:String(i+1),date:'2026-10-'+String(i+1).padStart(2,'0'),
  description:i===0?'Serviço raro':'Montagem',photos:[{id:'foto-ausente'}]
 }));
 const first=await f.bridge.listPage();
 assert.equal(first.total,23);
 assert.equal(first.reports.length,10);
 assert.equal(first.reports[0].number,'23');
 assert.equal(first.reports[0].photos,1);
 assert.equal(first.stats.work.lastNumber,23);
 const last=await f.bridge.listPage({page:9});
 assert.equal(last.page,3);
 assert.equal(last.reports.length,3);
 const found=await f.bridge.listPage({workId:'work',search:'raro'});
 assert.equal(found.total,1);
 assert.equal(found.reports[0].id,'r1');
 assert.equal((await f.bridge.getReport('r1')).data.activities,'Serviço raro');
});


test('editar somente o texto mantém fotos existentes sem baixá-las novamente',async()=>{let f=fixture(),w=await f.bridge.save({kind:'work',data:work}),p=await f.bridge.upload({});let data={...report(w.id),photos:[{id:p.id,width:800,height:600,caption:'Vista geral'}]},r=await f.bridge.save({kind:'report',data});f.stored.clear();const saved=await f.bridge.save({kind:'report',id:r.id,revision:r.revision,data:{...data,activities:'Editado'}});assert.equal(saved.data.photos[0].id,p.id);assert.equal(f.state.diary[0].photos[0].name,'foto.jpg');assert.equal(f.state.diary.length,1)});
