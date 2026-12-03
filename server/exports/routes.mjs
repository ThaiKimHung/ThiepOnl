export function registerExportRoutes(app,{manager,admin,wedding}){
 app.post('/api/weddings/:slug/exports',admin,wedding,(req,res,next)=>{try{res.status(202).json(manager.create(req.w,req.body));}catch(e){if(e.status)return res.status(e.status).json({error:e.message});next(e);}});
 app.get('/api/exports/:id',admin,(req,res)=>{const job=manager.get(req.params.id);job?res.json(job):res.status(404).json({error:'Không tìm thấy lần xuất'});});
 const cancel=(req,res)=>{const job=manager.cancel(req.params.id);job?res.json(job):res.status(404).json({error:'Không tìm thấy lần xuất'});};
 app.post('/api/exports/:id/cancel',admin,cancel);app.delete('/api/exports/:id',admin,cancel);
 app.get('/api/exports/:id/file',admin,(req,res)=>{const file=manager.file(req.params.id);if(!file)return res.status(409).json({error:'Video chưa xuất xong'});res.download(file.path,file.name);});
 app.get('/api/internal/exports/:id/snapshot',(req,res)=>{const snap=manager.snapshot(req.params.id,req.get('x-export-token'));if(!snap)return res.status(401).json({error:'Phiên dựng video không hợp lệ'});res.set('cache-control','no-store').json(snap);});
}
