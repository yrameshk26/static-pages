const paths = {
play:'<path d="M8 5l12 7-12 7z" fill="currentColor" stroke="none"/>',
pause:'<path d="M9 5H6v14h3zm9 0h-3v14h3z" fill="currentColor" stroke="none"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
gear:'<circle cx="12" cy="12" r="3.5"/><path d="m20 13.6 1-1.6-1-1.6-1.9-.4-.7-1.6 1-1.6-1.3-1.3-1.7.9-1.6-.7-.4-1.9h-1.9l-.4 1.9-1.6.7-1.7-.9-1.3 1.3 1 1.6-.7 1.6-1.9.4-1 1.6 1 1.6 1.9.4.7 1.6-1 1.6 1.3 1.3 1.7-.9 1.6.7.4 1.9h1.9l.4-1.9 1.6-.7 1.7.9 1.3-1.3-1-1.6.7-1.6z"/>',
expand:'<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/>',
link:'<path d="M10 14l4-4m-6 0-3 3a4 4 0 0 0 6 6l3-3m-4-8 3-3a4 4 0 0 1 6 6l-3 3"/>',
clipboard:'<path d="M9 5H6v15h12V5h-3M9 4h6v4H9z"/>',
list:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
shield:'<path d="m12 3 7 3v5c0 4-2.8 7.3-7 10-4.2-2.7-7-6-7-10V6z"/><path d="m9 12 2 2 4-4"/>',
volume:'<path d="M3 9h4l5-4v14l-5-4H3zM15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
mute:'<path d="M3 9h4l5-4v14l-5-4H3zm13 1 5 5m0-5-5 5"/>',
x:'<path d="m6 6 12 12M18 6 6 18"/>',
youtube:'<rect x="2" y="5" width="20" height="14" rx="4" fill="#ff4250" stroke="none"/><path d="m10 8.5 6 3.5-6 3.5z" fill="white" stroke="none"/>'
};
export function icon(name) {
 const wrap=document.createElement('i');
 // SVG markup is exclusively from the static map above; never from URLs, playlists or user text.
 wrap.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||'')+'</svg>';
 return wrap;
}
export function setIcon(el,name){el.replaceChildren(icon(name));}
export function drawIcons(){for(const place of document.querySelectorAll('[data-icon]')) place.replaceWith(icon(place.dataset.icon));}
