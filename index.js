// Simple Smart Study Planner single-file
    const LS_KEY = 'smartStudy.tasks.v1';
    let tasks = [];
    let editId = null;

    // Helpers
    const $ = id => document.getElementById(id);
    function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}

    function saveTasks(){localStorage.setItem(LS_KEY, JSON.stringify(tasks));}
    function loadTasks(){ const raw = localStorage.getItem(LS_KEY); tasks = raw ? JSON.parse(raw) : []; }

    function formatDateISO(d){ if(!d) return ''; const dt = new Date(d); return dt.toLocaleDateString(); }

    // Render task list
    function renderTasks(filter={subj:'all',priority:'all'}){
      const list = $('tasksList'); list.innerHTML='';
      const subs = new Set();
      tasks.slice().sort((a,b)=> new Date(a.due||0)-new Date(b.due||0)).forEach(t=>{
        subs.add(t.subject||'General');
        if(filter.subj!=='all' && (t.subject||'General')!==filter.subj) return;
        if(filter.priority!=='all' && t.priority!==filter.priority) return;

        const el = document.createElement('div'); el.className='task';
        const left = document.createElement('div');
        left.style.minWidth='220px';
        left.innerHTML = `<div class="title">${escapeHtml(t.title)}</div><div class="meta">${escapeHtml(t.subject||'General')} • ${t.priority} • due: ${t.due?formatDateISO(t.due):'—'}</div>`;

        const progress = document.createElement('div'); progress.className='progress'; const inner = document.createElement('i'); inner.style.width=(t.progress||0)+'%'; progress.appendChild(inner);

        const ctrls = document.createElement('div'); ctrls.className='controls';
        const edit = createBtn('Edit',()=> startEdit(t.id));
        const del = createBtn('Del',()=> { if(confirm('Delete task?')){ tasks = tasks.filter(x=>x.id!==t.id); saveTasks(); renderAll(); }});
        const toggle = createBtn(t.done? 'Undone':'Done', ()=>{ t.done=!t.done; saveTasks(); renderAll(); });
        ctrls.appendChild(progress); ctrls.appendChild(toggle); ctrls.appendChild(edit); ctrls.appendChild(del);

        el.appendChild(left); el.appendChild(ctrls);
        list.appendChild(el);
      });

      // update subject filter
      const sel = $('filterSubj'); const prev = sel.value || 'all'; sel.innerHTML = '<option value="all">All subjects</option>';
      Array.from(subs).sort().forEach(s=>{ const o = document.createElement('option'); o.value=s; o.textContent=s; sel.appendChild(o); });
      sel.value = prev;
    }

    function createBtn(text,fn){ const b=document.createElement('button'); b.className='sm'; b.textContent=text; b.addEventListener('click',fn); return b }

    function startEdit(id){ const t = tasks.find(x=>x.id===id); if(!t) return; editId=id; $('formMode').textContent='Mode: Edit'; $('title').value=t.title; $('subject').value=t.subject||''; $('priority').value=t.priority||'medium'; $('due').value=t.due||''; $('duration').value=t.duration||2; $('reminder').value=t.reminder||''; $('notes').value=t.notes||''; $('progress').value=t.progress||0; $('title').focus(); }
    function clearForm(){ editId=null; $('formMode').textContent='Mode: New'; $('taskForm').reset(); $('progress').value=0; }

    function renderTimeline(filter={subj:'all',priority:'all'}){
      const grid = $('timelineGrid'); const stage = $('timelineStage'); grid.innerHTML=''; stage.innerHTML='';
      const days = 30; const today = new Date(); today.setHours(0,0,0,0);
      $('todayLabel').textContent = today.toLocaleDateString();

      for(let i=0;i<days;i++){ const d = new Date(today); d.setDate(d.getDate()+i); const el = document.createElement('div'); el.className='day'; el.textContent = d.toLocaleDateString(undefined,{month:'short',day:'numeric'}); grid.appendChild(el); }

      // Place bars
      const pixelPerDay = 66; // matches .day min-width + gap approx
      tasks.forEach(t=>{
        const subj = t.subject||'General'; if(filter.subj!=='all' && subj!==filter.subj) return; if(filter.priority!=='all' && t.priority!==filter.priority) return;
        const due = t.due ? new Date(t.due) : null;
        const start = new Date(today);
        const end = due ? new Date(due) : new Date(today);
        end.setHours(0,0,0,0);
        const diff = Math.round((end - start) / (1000*60*60*24));
        if(diff < -7 || diff > days) return; // skip out-of-range
        const left = Math.max(0, diff) * pixelPerDay;
        const width = 36 + (Math.min(Math.max((t.duration||2)/2,0),10) * 10); // visual width based on duration

        const bar = document.createElement('div'); bar.className='bar';
        bar.style.left = left+'px'; bar.style.width = width+'px';
        bar.style.background = t.priority==='high' ? 'linear-gradient(90deg,#fca5a5,#fb7185)' : t.priority==='medium' ? 'linear-gradient(90deg,#60a5fa,#7dd3fc)' : 'linear-gradient(90deg,#bbf7d0,#34d399)';
        bar.style.position='absolute';
        bar.innerHTML = `<div style="display:flex;align-items:center;gap:8px"><span class="dot"></span><span style="font-size:12px">${escapeHtml(t.title)}</span></div>`;
        bar.title = `${t.title} — due ${t.due||'no date'} — ${t.progress||0}%`;
        stage.appendChild(bar);
      });
    }

    function scheduleReminders(){ // schedule from tasks; reminders only while page open
      // clear previous timers
      if(window._plannerTimers){ window._plannerTimers.forEach(t=>clearTimeout(t)); }
      window._plannerTimers = [];
      const now = Date.now();
      tasks.forEach(t=>{
        if(!t.reminder || !t.due) return;
        const due = new Date(t.due); due.setHours(9,0,0,0); // default time 9am if not specified? We'll use midnight -> keep to date
        // compute reminder time: due at 23:59 of due date
        const dueTime = new Date(t.due); dueTime.setHours(23,59,0,0);
        const msBefore = (t.reminder||0) * 60 * 1000;
        const when = dueTime.getTime() - msBefore;
        const delta = when - now;
        if(delta>0){ const id = setTimeout(()=>{ notify(`Reminder: ${t.title}`, `Due ${t.due} — ${t.subject||'General'}`); }, delta); window._plannerTimers.push(id); }
      });
    }

    function notify(title, body){
      if('Notification' in window && Notification.permission === 'granted'){
        new Notification(title, { body });
      } else if('Notification' in window && Notification.permission !== 'denied'){
        Notification.requestPermission().then(perm=>{ if(perm==='granted') new Notification(title,{body}); else alert(title+'\n'+body); });
      } else { alert(title+'\n'+body); }
    }

    function renderAll(){ renderTasks(getFilters()); renderTimeline(getFilters()); scheduleReminders(); }

    function getFilters(){ const subj=$('filterSubj').value||'all'; const priority=$('filterPriority').value||'all'; return {subj,priority}; }

    // Form handling
    $('taskForm').addEventListener('submit', e=>{
      e.preventDefault(); const data = { title: $('title').value.trim(), subject: $('subject').value.trim(), priority: $('priority').value, due: $('due').value||'', duration: Number($('duration').value)||2, reminder: $('reminder').value?Number($('reminder').value):null, notes: $('notes').value.trim(), progress: Number($('progress').value)||0, done:false };
      if(!data.title) return alert('Please provide a title');
      if(editId){ const t = tasks.find(x=>x.id===editId); if(t){ Object.assign(t,data); editId=null; $('formMode').textContent='Mode: New'; }} else { data.id = uid(); tasks.push(data); }
      saveTasks(); clearForm(); renderAll();
    });

    $('clearBtn').addEventListener('click', ()=>{ if(confirm('Clear all tasks from this device?')){ tasks=[]; saveTasks(); renderAll(); }});

    $('exportBtn').addEventListener('click', ()=>{
      const blob = new Blob([JSON.stringify(tasks, null, 2)], {type:'application/json'});
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href=url; a.download = 'study-planner-export.json'; a.click(); URL.revokeObjectURL(url);
    });
    $('importBtn').addEventListener('click', ()=> $('importFile').click());
    $('importFile').addEventListener('change', async e=>{
      const f = e.target.files[0]; if(!f) return; try{ const txt = await f.text(); const parsed = JSON.parse(txt); if(Array.isArray(parsed)){ tasks = parsed; saveTasks(); renderAll(); alert('Imported '+parsed.length+' tasks'); } else alert('Invalid file'); }catch(err){ alert('Could not import file'); }
    });

    $('applyFilter').addEventListener('click', ()=> renderAll());
    $('resetFilter').addEventListener('click', ()=>{ $('filterSubj').value='all'; $('filterPriority').value='all'; renderAll(); });

    function escapeHtml(s){ if(!s) return ''; return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

    // initial load
    loadTasks(); renderAll();

    // request notification permission on user gesture
    document.addEventListener('click', ()=>{ if('Notification' in window && Notification.permission==='default') Notification.requestPermission(); }, {once:true});

    // expose small API for debugging
    window._planner = { tasks, saveTasks, loadTasks, renderAll };