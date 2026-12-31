(async () => {
const { chromium } = await import('@playwright/test');
const browser = await chromium.launch({channel:'msedge'});
const stamp = '2026-10-17T12:00:00.000Z';
const apps = Array.from({length:40}, (_,i)=>({id:`a${i}`,title:`Engineer ${i}`,companyName:'Example',status:'APPLIED',dateApplied:stamp,createdAt:stamp,updatedAt:stamp,notes:'Long note. '.repeat(500),description:'Description. '.repeat(300),source:'LinkedIn',location:'Remote'}));
const data = {
'/auth/me':{user:{id:'tester',email:'test@example.test',name:'Test',createdAt:stamp}},
'/applications':{applications:apps}, '/applications/history':{history:[]},
'/interviews':{interviews:apps.map((a,i)=>({id:`i${i}`,applicationId:a.id,applicationTitle:a.title,companyName:'Example',type:'PHONE_SCREEN',outcome:'SCHEDULED',scheduledAt:stamp,createdAt:stamp,updatedAt:stamp,notes:'Notes. '.repeat(500)}))},
'/tasks':{tasks:apps.map((a,i)=>({id:`t${i}`,title:`Follow up ${i}`,applicationId:a.id,applicationTitle:a.title,companyName:'Example',type:'FOLLOW_UP',dueDate:stamp,completedAt:null,description:'Notes. '.repeat(500),createdAt:stamp,updatedAt:stamp}))},
'/contacts':{contacts:apps.map((a,i)=>({id:`c${i}`,name:`Contact ${i}`,companyName:'Example',relationship:'RECRUITER',notes:'Notes. '.repeat(500),createdAt:stamp,updatedAt:stamp}))},
'/resumes':{resumes:apps.map((a,i)=>({id:`r${i}`,name:`Resume ${i}`,originalFileName:'resume.pdf',sizeBytes:1024,createdAt:stamp,updatedAt:stamp,archivedAt:null,applicationCount:0}))}
};
for (const [width,height] of [[1440,900],[1000,700],[390,844],[844,390]]) {
 const page = await browser.newPage({viewport:{width,height}});
 page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
 await page.route('**/*', async route=>{
 const req=route.request(); const u=new URL(req.url());
 if(['fetch','xhr'].includes(req.resourceType()) && !u.pathname.startsWith('/_next/')) return route.fulfill({json:data[u.pathname] ?? {history:[],activities:[],preferences:{}}});
 if(u.hostname==='127.0.0.1') return route.continue();
 return route.abort();
 });
 await page.goto('http://127.0.0.1:3105');
 await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();
 for(const name of ['Applications','Interviews','Tasks','Contacts','Resumes']) {
  const toggle=page.getByRole('button',{name:'Open navigation menu',exact:true});
  if(await toggle.isVisible()) await toggle.click();
  await page.getByRole('navigation',{name:'Workspace'}).getByRole('button',{name,exact:true}).click();
  const list=page.locator(name==='Resumes'?'.resume-card-grid':'.application-list:visible, .mobile-grouped-list:visible').first();
  await list.waitFor();
  const before=await page.locator('.topbar').boundingBox();
  const dims=await list.evaluate(el=>{el.scrollTop=400;return {height:el.clientHeight,total:el.scrollHeight,scroll:el.scrollTop,body:document.documentElement.scrollHeight,viewport:innerHeight};});
  if(dims.scroll===0||dims.height<30||dims.body>height+1) throw Error(`${width} ${name}: ${JSON.stringify(dims)}`);
  const after=await page.locator('.topbar').boundingBox();
  if(before.y!==after.y) throw Error('Header moved');
  console.log(width,height,name,JSON.stringify(dims));
  if(name==='Applications') {
   await list.locator('button').first().click();
   const detail=page.locator('.application-detail-panel:visible');
   await detail.waitFor();
   const d=await detail.evaluate(el=>{el.scrollTop=400;return {scroll:el.scrollTop,height:el.clientHeight,total:el.scrollHeight,body:document.documentElement.scrollHeight};});
   if(!d.scroll||d.body>height+1) throw Error('Detail scroll '+JSON.stringify(d));
   if(width===1440) await page.screenshot({path:'scroll-desktop.png'});
   if(width<=1100) await page.locator('.mobile-detail-back:visible').click();
   else await page.getByRole('button',{name:'Collapse application details',exact:true}).click();
   if(width===390) await page.screenshot({path:'scroll-mobile.png'});
  }
 }
 await page.close();
}
await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});

