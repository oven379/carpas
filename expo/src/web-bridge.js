import { APP_BOOT_VERSION } from './config'

const STORAGE_PREFIX = 'cp.mvp.v1.'

/**
 * Выполняется до загрузки сайта: флаг нативного приложения, viewport, сессия из SecureStore
 * и отчёт о смене маршрута (HashRouter меняет адрес через history.pushState, hashchange не приходит).
 */
export function bootstrapJs(session, { clearAuth = false } = {}) {
  const sessionJson = JSON.stringify(session || null).replace(/</g, '\\u003c')
  return `
    (function () {
      window.__CARPAS_NATIVE_APP__ = true;
      try {
        document.documentElement.setAttribute('data-native-app', '1');
        var meta = document.querySelector('meta[name="viewport"]');
        if (!meta) {
          meta = document.createElement('meta');
          meta.setAttribute('name', 'viewport');
          document.head && document.head.appendChild(meta);
        }
        meta.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
      } catch (e) {}
      try {
        var session = ${sessionJson};
        var prefix = '${STORAGE_PREFIX}';
        function put(key, value) {
          if (value === undefined || value === null || value === '') return;
          localStorage.setItem(prefix + key, JSON.stringify(value));
          sessionStorage.setItem(prefix + key, JSON.stringify(value));
        }
        if (${clearAuth ? 'true' : 'false'}) {
          // Выход из нативного экрана: сайт не должен восстановить сессию из своего хранилища.
          ['auth.owner', 'auth.ownerToken', 'auth.detailingId', 'auth.detailingToken'].forEach(function (key) {
            localStorage.removeItem(prefix + key);
            sessionStorage.removeItem(prefix + key);
          });
        } else if (session && session.appBootVersion === '${APP_BOOT_VERSION}') {
          put('auth.owner', session.owner || null);
          put('auth.ownerToken', session.ownerToken || '');
          put('auth.detailingId', session.detailingId || '');
          put('auth.detailingToken', session.detailingToken || '');
        }
      } catch (e) {}
      try {
        function sendRoute() {
          try {
            var path = String(window.location.hash || '').replace(/^#/, '') || '/';
            window.ReactNativeWebView && window.ReactNativeWebView.postMessage(
              JSON.stringify({ type: 'carpas-route', path: path })
            );
          } catch (e) {}
        }
        window.__carpasSendRoute = sendRoute;
        ['pushState', 'replaceState'].forEach(function (name) {
          var original = window.history[name];
          window.history[name] = function () {
            var result = original.apply(this, arguments);
            setTimeout(sendRoute, 0);
            return result;
          };
        });
        window.addEventListener('popstate', sendRoute);
        window.addEventListener('hashchange', sendRoute);
      } catch (e) {}
    })();
    true;
  `
}

/** Выполняется после загрузки: отдаёт сессию и текущий маршрут приложению. */
export const SESSION_BRIDGE_JS = `
  (function () {
    function readJson(key) {
      try {
        var raw = localStorage.getItem(key) || sessionStorage.getItem(key) || '';
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    }
    function sendSession() {
      try {
        var payload = {
          type: 'carpas-session',
          owner: readJson('${STORAGE_PREFIX}auth.owner'),
          ownerToken: readJson('${STORAGE_PREFIX}auth.ownerToken') || '',
          detailingId: readJson('${STORAGE_PREFIX}auth.detailingId') || '',
          detailingToken: readJson('${STORAGE_PREFIX}auth.detailingToken') || ''
        };
        window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      } catch (e) {}
    }
    window.__carpasSendSession = sendSession;
    sendSession();
    window.__carpasSendRoute && window.__carpasSendRoute();
    if (!window.__carpasSessionTimer) window.__carpasSessionTimer = setInterval(sendSession, 4000);
  })();
  true;
`

export const REQUEST_SESSION_JS = `
  try { window.__carpasSendSession && window.__carpasSendSession(); } catch (e) {}
  true;
`
