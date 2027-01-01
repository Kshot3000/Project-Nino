// Starts the walk-through on a home's own page, both in the file a realtor sends and on the page behind a link. No imports: share.js puts this file as text inside that file.
export function startWalk(make, rooms) {
  const box = document.getElementById('walk'), play = document.getElementById('play'), name = document.getElementById('name'); if (!rooms.length) return box.remove();
  const walk = make(box, rooms, { onroom: (r) => { name.textContent = r.name || ''; } }), off = () => { on = false; if (play) play.textContent = 'Show me around'; }; let on = false; box.addEventListener('fw-stop', off);
  if (play) play.onclick = () => { if (on) return walk.stop(); on = true; play.textContent = 'Stop'; walk.play(rooms.map((r) => r.id), 3200, off); };
}
