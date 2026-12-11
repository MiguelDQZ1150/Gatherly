import {describe,expect,it} from 'vitest';
import {detectInstallPlatform} from '../../client/src/app/pwa-install-platform';

describe('guías de instalación por dispositivo',()=>{
  it('distingue iPhone y iPad que usa agente de escritorio',()=>{
    expect(detectInstallPlatform({userAgent:'Mozilla/5.0 (iPhone) AppleWebKit Safari/604.1',platform:'iPhone',maxTouchPoints:5}).os).toBe('ios');
    expect(detectInstallPlatform({userAgent:'Mozilla/5.0 (Macintosh) Version/18 Safari/605.1',platform:'MacIntel',maxTouchPoints:5}).os).toBe('ios');
    expect(detectInstallPlatform({userAgent:'Mozilla/5.0 Macintosh Version/18 Safari/605.1',platform:'MacIntel',maxTouchPoints:0})).toEqual({os:'macos',browser:'safari',embedded:false});
  });
  it('adapta las guías de Android a Chrome, Samsung Internet, Edge y Firefox',()=>{
    for(const [agent,browser] of [['Chrome/145.0','chrome'],['Chrome/145 SamsungBrowser/30','samsung'],['Chrome/145 EdgA/145','edge'],['Firefox/145','firefox']] as const){
      const result=detectInstallPlatform({userAgent:`Mozilla/5.0 (Linux; Android 15) ${agent}`,platform:'Linux armv8',maxTouchPoints:5});
      expect(result.os).toBe('android');expect(result.browser).toBe(browser);expect(result.embedded).toBe(false);
    }
  });
  it('identifica navegadores integrados que requieren abrir el enlace fuera de la app',()=>{
    for(const agent of ['Instagram','FBAN/FB4A','WhatsApp','wv','GSA/145'])expect(detectInstallPlatform({userAgent:`Android Chrome/145 ${agent}`,platform:'Linux',maxTouchPoints:5}).embedded).toBe(true);
  });
  it('no confunde Chrome en iPhone con Safari ni Edge de escritorio con Chrome',()=>{
    expect(detectInstallPlatform({userAgent:'iPhone CriOS/145 Safari/604.1',platform:'iPhone',maxTouchPoints:5}).browser).toBe('chrome');
    expect(detectInstallPlatform({userAgent:'Windows Chrome/145 Safari/537.36 Edg/145',platform:'Win32',maxTouchPoints:0}).browser).toBe('edge');
  });
});
