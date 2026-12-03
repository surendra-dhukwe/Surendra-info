const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
let profile = {};
let profilePhotoUrl = '', websitePhotoUrl = '';
let secretClicks = 0, clickTimer;
const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = value => {
  try { const u = new URL(value); return ['http:','https:','mailto:','tel:'].includes(u.protocol) ? u.href : ''; }
  catch { return ''; }
};
const showModal = id => { $('#'+id).classList.add('open'); $('#'+id).setAttribute('aria-hidden','false'); };
const hideModal = id => { $('#'+id).classList.remove('open'); $('#'+id).setAttribute('aria-hidden','true'); };
function toast(msg){ const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2500); }
function rich(html){ return html || '<span class="empty-copy">Add details in edit mode.</span>'; }
function render(p){
  profile=p||{};
  const name=p.name||'Your Name';
  $('#name').innerHTML=`${escapeHtml(name)}<span>.</span>`;
  $('#navName').textContent=p.name||'Surendra'; $('#footerName').textContent=name;
  $('#role').textContent=p.role||'Your professional role';
  $('#tagline').textContent=p.tagline||'A short professional introduction will appear here.';
  $('#about').innerHTML=p.about||'Your professional summary will appear here.';
  if(p.photo){$('#photo').src=p.photo;$('#photo').hidden=false;$('#photoPlaceholder').hidden=true;}
  else{$('#photo').hidden=true;$('#photoPlaceholder').hidden=false;}
  $('#skills').innerHTML=(p.skills||[]).length?p.skills.map(x=>`<span class="chip">${escapeHtml(x)}</span>`).join(''):'<span class="muted">Add your skills in edit mode.</span>';
  $('#experience').innerHTML=(p.experience||[]).length?p.experience.map(x=>`<div class="timeline-item"><h4 class="item-title">${escapeHtml(x.title)}</h4><div class="item-meta">${escapeHtml(x.company)}${x.period?' · '+escapeHtml(x.period):''}</div><div class="item-desc">${x.description||''}</div></div>`).join(''):'Your work experience will appear here.';
  $('#education').innerHTML=(p.education||[]).length?p.education.map(x=>`<div class="info-card"><h4>${escapeHtml(x.degree)}</h4><p>${escapeHtml(x.institute)}${x.year?' · '+escapeHtml(x.year):''}</p><div class="item-desc">${x.details||''}</div></div>`).join(''):'Your education details will appear here.';
  const projects=p.projects||[];
  $('#projectsList').innerHTML=projects.length?projects.map(x=>`<article class="project-card">${x.image?`<img class="project-image" src="${escapeHtml(x.image)}" alt="">`:''}<h4>${escapeHtml(x.title)}</h4><div class="item-desc">${x.description||''}</div>${safeUrl(x.url)?`<p><a class="text-link" href="${escapeHtml(safeUrl(x.url))}" target="_blank" rel="noopener">View project ↗</a></p>`:''}</article>`).join(''):'Your projects and website links will appear here.';
  const featured=!!(p.websiteUrl||p.websitePhoto||p.websiteCaption);
  $('#websiteFeature').hidden=!featured;
  if(featured){$('#websitePhoto').hidden=!p.websitePhoto;if(p.websitePhoto)$('#websitePhoto').src=p.websitePhoto;$('#websiteCaption').textContent=p.websiteCaption||'Featured website';const u=safeUrl(p.websiteUrl);$('#websiteUrl').hidden=!u;if(u)$('#websiteUrl').href=u;}
  const links=[];
  if(p.phone)links.push(['☎','Phone',`tel:${p.phone.replace(/[^\d+]/g,'')}`]);
  if(p.whatsapp)links.push(['◉','WhatsApp',`https://wa.me/${p.whatsapp.replace(/\D/g,'')}`]);
  if(p.email)links.push(['✉','Gmail',`mailto:${p.email}`]);
  if(p.github&&safeUrl(p.github))links.push(['⌘','GitHub',safeUrl(p.github)]);
  if(p.websiteUrl&&safeUrl(p.websiteUrl))links.push(['↗','Website',safeUrl(p.websiteUrl)]);
  if(p.location)links.push(['⌖','Location',null,p.location]);
  $('#contactLinks').innerHTML=links.map(([icon,label,url,plain])=>url?`<a class="contact-link" href="${escapeHtml(url)}" target="${url.startsWith('mailto:')||url.startsWith('tel:')?'_self':'_blank'}" rel="noopener">${icon} ${label}</a>`:`<span class="contact-link">${icon} ${escapeHtml(plain)}</span>`).join('')||'<span class="muted">Contact details will appear here.</span>';
  $('#year').textContent=new Date().getFullYear();
}
async function load(){try{const r=await fetch('/api/profile');if(!r.ok)throw 0;render(await r.json());}catch{toast('Could not connect to server. Check MongoDB.');}}
$('#secretButton').addEventListener('click',()=>{
  secretClicks++;clearTimeout(clickTimer);
  clickTimer=setTimeout(()=>secretClicks=0,1200);
  if(secretClicks>=3){secretClicks=0;showModal('loginModal');setTimeout(()=>$('#password').focus(),100);}
});
$$('[data-close]').forEach(b=>b.addEventListener('click',()=>hideModal(b.dataset.close)));
$$('.modal').forEach(m=>m.addEventListener('click',e=>{if(e.target===m)hideModal(m.id);}));
$('#loginForm').addEventListener('submit',async e=>{
  e.preventDefault();$('#loginError').textContent='';
  try{const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:$('#password').value})});const d=await r.json();if(!r.ok)throw Error(d.error);hideModal('loginModal');$('#password').value='';await openEditor();}
  catch(err){$('#loginError').textContent=err.message||'Login failed.';}
});
async function openEditor(){
  const r=await fetch('/api/auth');if(!r.ok){showModal('loginModal');return;}
  fillEditor(profile);showModal('editorModal');
}
function setVal(name,val){const el=$(`[name="${name}"]`);if(el)el.value=val||'';}
function fillEditor(p){
  ['name','role','tagline','phone','whatsapp','email','github','location','websiteUrl','websiteCaption'].forEach(k=>setVal(k,p[k]));
  $('#aboutEditor').innerHTML=p.about||'';
  profilePhotoUrl=p.photo||'';websitePhotoUrl=p.websitePhoto||'';
  preview('#profilePreview',profilePhotoUrl);preview('#websitePreview',websitePhotoUrl);
  $('#skillsEditor').innerHTML='';(p.skills||[]).forEach(addSkillRow);
  $('#experienceEditor').innerHTML='';(p.experience||[]).forEach(addExperienceRow);
  $('#educationEditor').innerHTML='';(p.education||[]).forEach(addEducationRow);
  $('#projectsEditor').innerHTML='';(p.projects||[]).forEach(addProjectRow);
  if(!(p.skills||[]).length)addSkillRow('');
}
function preview(sel,url){$(sel).innerHTML=url?`<img src="${escapeHtml(url)}" alt="Preview">`:'No image selected';}
function removeButton(){return '<button type="button" class="delete-item">Delete</button>';}
function addSkillRow(v=''){const d=document.createElement('div');d.className='repeat-item';d.innerHTML=`<input class="wide skill-value" placeholder="Skill name" value="${escapeHtml(v)}">${removeButton()}`;$('#skillsEditor').append(d);wireDelete(d);}
function addExperienceRow(x={}){const d=document.createElement('div');d.className='repeat-item';d.innerHTML=`<input class="exp-title" placeholder="Job title / role" value="${escapeHtml(x.title||'')}"><input class="exp-company" placeholder="Company" value="${escapeHtml(x.company||'')}"><input class="exp-period" placeholder="Period" value="${escapeHtml(x.period||'')}"><textarea class="wide exp-desc" rows="2" placeholder="Description (bold/italic HTML supported)">${escapeHtml(x.description||'')}</textarea>${removeButton()}`;$('#experienceEditor').append(d);wireDelete(d);}
function addEducationRow(x={}){const d=document.createElement('div');d.className='repeat-item';d.innerHTML=`<input class="edu-degree" placeholder="Degree / course" value="${escapeHtml(x.degree||'')}"><input class="edu-institute" placeholder="Institute" value="${escapeHtml(x.institute||'')}"><input class="edu-year" placeholder="Year" value="${escapeHtml(x.year||'')}"><textarea class="wide edu-details" rows="2" placeholder="Details">${escapeHtml(x.details||'')}</textarea>${removeButton()}`;$('#educationEditor').append(d);wireDelete(d);}
function addProjectRow(x={}){const d=document.createElement('div');d.className='repeat-item';d.innerHTML=`<input class="project-title" placeholder="Project title" value="${escapeHtml(x.title||'')}"><input class="project-url" placeholder="Website / GitHub URL" value="${escapeHtml(x.url||'')}"><textarea class="wide project-desc" rows="2" placeholder="Project description">${escapeHtml(x.description||'')}</textarea><input class="wide project-image" placeholder="Image URL (optional)" value="${escapeHtml(x.image||'')}">${removeButton()}`;$('#projectsEditor').append(d);wireDelete(d);}
function wireDelete(d){$('.delete-item',d).addEventListener('click',()=>d.remove());}
$('#addSkill').onclick=()=>addSkillRow('');$('#addExperience').onclick=()=>addExperienceRow();$('#addEducation').onclick=()=>addEducationRow();$('#addProject').onclick=()=>addProjectRow();
$$('.tab').forEach(b=>b.addEventListener('click',()=>{$$('.tab').forEach(x=>x.classList.toggle('active',x===b));$$('.tab-panel').forEach(x=>x.classList.toggle('active',x.id===b.dataset.tab));}));
$$('[data-format]').forEach(b=>b.addEventListener('click',()=>{const cmd=b.dataset.format;$('#aboutEditor').focus();document.execCommand(cmd,false,null);}));
async function upload(input,previewSel){const file=input.files[0];if(!file)return '';if(file.size>5*1024*1024){toast('Image must be under 5 MB.');input.value='';return '';}const fd=new FormData();fd.append('image',file);const r=await fetch('/api/upload',{method:'POST',body:fd});const d=await r.json();if(!r.ok)throw Error(d.error);preview(previewSel,d.url);return d.url;}
$('#profileUpload').addEventListener('change',async()=>{try{profilePhotoUrl=await upload($('#profileUpload'),'#profilePreview')||profilePhotoUrl;}catch(e){toast(e.message);}});
$('#websiteUpload').addEventListener('change',async()=>{try{websitePhotoUrl=await upload($('#websiteUpload'),'#websitePreview')||websitePhotoUrl;}catch(e){toast(e.message);}});
$('#editorForm').addEventListener('submit',async e=>{
  e.preventDefault();$('#saveStatus').textContent='Saving…';
  const val=n=>$(`[name="${n}"]`).value.trim();
  const data={};
  ['name','role','tagline','phone','whatsapp','email','github','location','websiteUrl','websiteCaption'].forEach(k=>data[k]=val(k));
  data.about=$('#aboutEditor').innerHTML;data.photo=profilePhotoUrl;data.websitePhoto=websitePhotoUrl;
  data.skills=$$('.skill-value',$('#skillsEditor')).map(x=>x.value.trim()).filter(Boolean);
  data.experience=$$('.repeat-item',$('#experienceEditor')).map(d=>({title:$('.exp-title',d).value,company:$('.exp-company',d).value,period:$('.exp-period',d).value,description:$('.exp-desc',d).value})).filter(x=>x.title||x.company||x.description);
  data.education=$$('.repeat-item',$('#educationEditor')).map(d=>({degree:$('.edu-degree',d).value,institute:$('.edu-institute',d).value,year:$('.edu-year',d).value,details:$('.edu-details',d).value})).filter(x=>x.degree||x.institute);
  data.projects=$$('.repeat-item',$('#projectsEditor')).map(d=>({title:$('.project-title',d).value,url:$('.project-url',d).value,description:$('.project-desc',d).value,image:$('.project-image',d).value})).filter(x=>x.title||x.description);
  try{const r=await fetch('/api/profile',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const d=await r.json();if(!r.ok)throw Error(d.error);render(d.profile);$('#saveStatus').textContent='Saved';toast('Portfolio updated successfully.');}
  catch(err){$('#saveStatus').textContent=err.message||'Save failed';}
});
$('#logoutButton').addEventListener('click',async()=>{await fetch('/api/logout',{method:'POST'});hideModal('editorModal');toast('Signed out.');});
load();