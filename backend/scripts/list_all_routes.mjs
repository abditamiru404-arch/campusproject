import app from "../app.js";

function getRoutes(app) {
  const routes = [];

  function split(thing) {
    if (typeof thing === 'string') {
      return thing.split('/');
    } else if (thing.fast_slash) {
      return '';
    } else {
      var match = thing.toString()
        .replace('\\/?', '')
        .replace('(?=\\/|$)', '$')
        .match(/^\/\^((?:\\[.*+?^${}()|[\]\\\/]|[^.*+?^${}()|[\]\\\/])*)\$\//);
      return match
        ? match[1].replace(/\\(.)/g, '$1').split('/')
        : '<complex:' + thing.toString() + '>';
    }
  }

  function print(path, layer) {
    if (layer.route) {
      const routePath = layer.route.path;
      const methods = Object.keys(layer.route.methods).map(m => m.toUpperCase());
      methods.forEach(method => {
        routes.push({
          method,
          path: (path + routePath).replace(/\/+/g, '/').replace(/\/$/, '') || '/'
        });
      });
    } else if (layer.name === 'router' && layer.handle && layer.handle.stack) {
      const subPath = split(layer.regexp).filter(Boolean).join('/');
      layer.handle.stack.forEach(subLayer => {
        print((path + '/' + subPath).replace(/\/+/g, '/'), subLayer);
      });
    }
  }

  const router = app._router || app.router;
  router.stack.forEach(layer => print('', layer));
  return routes;
}

const allRoutes = getRoutes(app);
console.log(`TOTAL ENDPOINTS FOUND: ${allRoutes.length}`);
allRoutes.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
allRoutes.forEach(r => console.log(`${r.method.padEnd(7)} ${r.path}`));

process.exit(0);
