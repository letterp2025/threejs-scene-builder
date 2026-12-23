try {
  if (window.__SCENE_PANEL__) await import('./detached.js');
  else await import('./app.js');
} catch (error) {
  document.getElementById('status').textContent = 'Could not start Scene Builder. ' + error.message;
  console.error(error);
}
