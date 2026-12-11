export interface InstallPlatform {os:'ios'|'android'|'macos'|'desktop';browser:'safari'|'samsung'|'firefox'|'edge'|'chrome'|'other';embedded:boolean;}
/** Solo adapta las instrucciones. La instalación nativa se detecta por beforeinstallprompt. */
export function detectInstallPlatform(navigator:{userAgent:string;platform:string;maxTouchPoints:number}):InstallPlatform{
  const ua=navigator.userAgent;
  const ios=/iPad|iPhone|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const os=ios?'ios':/Android/i.test(ua)?'android':/Mac/i.test(navigator.platform)?'macos':'desktop';
  const browser=/SamsungBrowser/i.test(ua)?'samsung':/EdgA?\/|EdgiOS/i.test(ua)?'edge':/Firefox|FxiOS/i.test(ua)?'firefox':/Chrome|Chromium|CriOS/i.test(ua)?'chrome':/Safari/i.test(ua)?'safari':'other';
  return{os,browser,embedded:/FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|\bwv\b|WebView|GSA\//i.test(ua)};
}
