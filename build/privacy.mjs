// Draft privacy notice: DO NOT publish before the owner confirms the checklist.
// No third-party scripts or advertising are loaded by these pages.
const langs = ["en", "es", "tr"];
const path = l => (l === "en" ? "/" : "/" + l + "/") + "privacy/";
export const privacyLinks = {
  en: { privacy: "Privacy", contact: "Contact", nav: "Privacy and contact" },
  es: { privacy: "Privacidad", contact: "Contacto", nav: "Privacidad y contacto" },
  tr: { privacy: "Gizlilik", contact: "İletişim", nav: "Gizlilik ve iletişim" },
};
const words = {
  en: {
    title: "Privacy and contact | WOS Guide", heading: "Privacy and contact", language: "Language", home: "Home",
    draft: "OWNER REVIEW DRAFT — not an effective privacy policy. Do not publish until the owner has confirmed the details below.",
    sections: [
      ["Planning on this device", "Most tools work in your browser. The app saves game profile and preferences, rally rosters, event plans, attendance, stats, and inventory in local browser storage. The offline feature caches site pages and resources. Screenshot recognition for Foundry and Canyon runs locally in the browser; this tool does not send the pictures to the server. You can erase local site data in your browser settings, but that also removes saved plans and access keys. If you export a plan, image or backup code, protect it and share it only with people you intend to see it."],
      ["Optional cloud rosters and Discord", "If you choose to save a Rally roster online with the Alliance Pass, the Cloudflare Worker stores the roster name, type, leaders, marches, member nicknames and heroes, plus access-key hashes and an update time in Cloudflare KV. Anyone with its share link can read the roster; do not include sensitive information. The Discord webhook URL is stored on the server if you configure it. Sending a Foundry call-up forwards the message you choose to Discord. Foundry and Canyon plans and attendance are not saved to the roster server. Removing a local roster or clearing browser data does not delete the cloud roster: the current frontend has no cloud-roster delete button. Keep the edit/access details safe and arrange server-side removal through the owner. Removing the Discord integration is available in the Rallies settings. Copies already shared to others may remain."],
      ["Alliance Pass and payment", "Stripe hosts the checkout and receives payment details directly. This site's Worker uses the checkout-session identifier and paid status to issue a pass; its stored pass record includes the session identifier, alliance if supplied, tier and issue date. Pass keys and cloud edit tokens are saved in your browser; the server stores hashes for ongoing access checks. The code normally expires temporary checkout-claim records after 20 minutes (configurable). There is no automatic expiration set in the repository for permanent pass, roster or webhook records. Actual provider retention and operational logging must be confirmed before publication."],
      ["Site visits and external services", "The site loads GoatCounter for page-view measurement and Google Fonts for typography. The main app sends the section path and page title to GoatCounter; the static guides load its standard counter. Providers and hosting may receive network details such as IP addresses and browser information when resources are requested. External links, including the official Gift Code Center, Ko-fi and Stripe, lead to services with their own privacy policies. This draft adds no advertising code and does not change tracking. The owner's actual analytics settings, logs and retention are still to be verified."],
      ["Advertising (not enabled by this draft)", "Before enabling Google AdSense, the owner must identify the advertising data and recipients, update this notice and implement the required consent controls. Advertising can involve third-party cookies, IP addresses, web beacons and other identifiers. This is a future setup note, not a statement that ads are already running. A real accept/reject/manage and withdrawal mechanism must exist before offering advertising that requires consent."],
      ["Your choices and requests", "Use your browser’s settings to remove local site data, and the site's export controls to save wanted plans first. For cloud or provider-held records, contact the owner to request access, correction or deletion, or to raise other privacy concerns. Specific rights and how to exercise them must be confirmed for the relevant law. Never post pass keys, edit tokens, payment details, other players' real personal data or Discord webhook URLs in a public request."],
    ],
    contact: "Contact and privacy requests",
    missing: "OWNER TO CONFIRM BEFORE PUBLICATION: legal controller name and required contact/address details; dedicated working support/privacy contact channel; actual data retention, recipients, transfers, lawful bases, applicable rights and supervisory authority; effective date. Do not send sensitive information until a verified contact channel is provided.",
    sources: "Provider information",
  },
  es: {
    title: "Privacidad y contacto | WOS Guide", heading: "Privacidad y contacto", language: "Idioma", home: "Inicio",
    draft: "BORRADOR PARA REVISIÓN DEL TITULAR — no es una política de privacidad vigente. No publicar hasta confirmar los datos pendientes.",
    sections: [
      ["Planificación en este dispositivo", "La mayoría de las herramientas funcionan en tu navegador. La app guarda el perfil de juego y las preferencias, listas de Rally, planes de eventos, asistencia, estadísticas e inventario en el almacenamiento local del navegador. La función sin conexión almacena páginas y recursos en caché. El reconocimiento de capturas de Foundry y Canyon se realiza en el navegador; esta herramienta no envía las imágenes al servidor. Puedes borrar los datos locales del sitio en los ajustes de tu navegador, pero también se borrarán los planes y las claves de acceso guardados. Protege las imágenes, planes o códigos de copia de seguridad que exportes y compártelos solo con las personas que elijas."],
      ["Listas en la nube y Discord opcionales", "Si eliges guardar una lista de Rally en línea con el Pase de Alianza, el Worker de Cloudflare almacena en Cloudflare KV el nombre y tipo de lista, líderes, marchas, apodos y héroes de miembros, los hashes de las claves de acceso y la fecha de actualización. Cualquiera que tenga el enlace puede consultar la lista: evita incluir información sensible. Si configuras Discord, la URL de su webhook queda guardada en el servidor. Al enviar una convocatoria de Foundry, el mensaje que elijas se transmite a Discord. Los planes y la asistencia de Foundry y Canyon no se guardan en el servidor de listas. Borrar una lista local o los datos del navegador no borra la lista en la nube: actualmente no hay botón de eliminación en la interfaz. Conserva los datos de acceso y solicita al titular la eliminación del servidor. Puedes eliminar la integración con Discord desde los ajustes de Rallies. Las copias ya compartidas con otras personas pueden permanecer."],
      ["Pase de Alianza y pago", "Stripe aloja la página de pago y recibe directamente los datos de pago. El Worker del sitio utiliza el identificador de sesión y el estado del pago para emitir un pase; el registro del pase incluye el identificador de sesión, la alianza si se indica, el tipo de pase y la fecha de emisión. Las claves del pase y los tokens de edición de la nube se guardan en tu navegador; el servidor conserva hashes para comprobar el acceso. El código normalmente hace caducar los registros temporales de obtención del pase a los 20 minutos (configurable). El repositorio no establece una caducidad automática para los registros permanentes de pases, listas o webhooks. Deben confirmarse los plazos reales de conservación y los registros operativos de los proveedores antes de publicar."],
      ["Visitas y servicios externos", "El sitio carga GoatCounter para medir visitas y Google Fonts para la tipografía. La app principal envía a GoatCounter la ruta de la sección y el título de la página; las guías estáticas cargan su contador estándar. Los proveedores y el alojamiento pueden recibir datos de red, como la dirección IP e información del navegador, al solicitar recursos. Los enlaces externos, como el centro oficial de códigos, Ko-fi y Stripe, conducen a servicios con sus propias políticas. Este borrador no añade código de publicidad ni cambia el seguimiento. Queda por verificar la configuración real de analítica, los registros y la conservación."],
      ["Publicidad (no activada por este borrador)", "Antes de activar Google AdSense, el titular debe identificar los datos publicitarios y sus destinatarios, actualizar este aviso e implementar los controles de consentimiento necesarios. La publicidad puede utilizar cookies de terceros, direcciones IP, balizas web y otros identificadores. Es una nota de preparación, no una afirmación de que ya se muestran anuncios. Deben existir mecanismos reales para aceptar, rechazar, gestionar y retirar el consentimiento antes de ofrecer publicidad que lo requiera."],
      ["Tus opciones y solicitudes", "Elimina los datos locales desde los ajustes del navegador y utiliza antes las funciones de exportación si deseas conservar tus planes. Para datos almacenados en la nube o por proveedores, contacta con el titular para solicitar acceso, rectificación o supresión, o plantear otras cuestiones de privacidad. Los derechos concretos y cómo ejercerlos deben confirmarse según la legislación aplicable. Nunca publiques claves del pase, tokens de edición, datos de pago, datos personales reales de otros jugadores ni URLs de webhooks de Discord en una solicitud pública."],
    ],
    contact: "Contacto y solicitudes de privacidad",
    missing: "PENDIENTE DE CONFIRMACIÓN DEL TITULAR ANTES DE PUBLICAR: identidad legal y datos de contacto/domicilio exigibles del responsable; canal operativo específico de soporte y privacidad; conservación efectiva, destinatarios, transferencias, bases jurídicas, derechos aplicables y autoridad de control; fecha de entrada en vigor. No envíes información sensible hasta que exista un canal de contacto verificado.",
    sources: "Información de los proveedores",
  },
  tr: {
    title: "Gizlilik ve iletişim | WOS Guide", heading: "Gizlilik ve iletişim", language: "Dil", home: "Ana sayfa",
    draft: "SİTE SAHİBİNİN İNCELEMESİ İÇİN TASLAK — yürürlükte bir gizlilik politikası değildir. Eksik bilgiler doğrulanmadan yayımlanamaz.",
    sections: [
      ["Bu cihazdaki planlama", "Araçların çoğu tarayıcında çalışır. Uygulama oyun profilini, tercihleri, ralli kadrolarını, etkinlik planlarını, katılım bilgilerini, istatistikleri ve envanteri tarayıcının yerel depolamasına kaydeder. Çevrimdışı özellik site sayfalarını ve kaynakları önbelleğe alır. Foundry ve Canyon ekran görüntülerinin okunması tarayıcıda gerçekleşir; bu araç görüntüleri sunucuya göndermez. Tarayıcı ayarlarından yerel site verilerini silebilirsin, ancak bu işlem kayıtlı planları ve erişim anahtarlarını da siler. Dışa aktardığın planı, görseli veya yedekleme kodunu koru ve yalnızca istediğin kişilerle paylaş."],
      ["İsteğe bağlı bulut kadroları ve Discord", "İttifak Kartı ile çevrimiçi bir ralli kadrosu kaydetmeyi seçersen Cloudflare Worker; kadronun adını, türünü, liderleri, yürüyüşleri, üyelerin takma adlarını ve kahramanlarını, erişim anahtarlarının özetlerini ve güncelleme zamanını Cloudflare KV'de saklar. Paylaşım bağlantısına sahip herkes kadroyu okuyabilir; hassas bilgi ekleme. Discord'u yapılandırırsan webhook URL'si sunucuda saklanır. Foundry çağrısı gönderdiğinde seçtiğin mesaj Discord'a iletilir. Foundry ve Canyon planları ve katılım bilgileri kadro sunucusunda saklanmaz. Yerel kadroyu veya tarayıcı verilerini silmek bulut kadrosunu silmez; mevcut arayüzde buluttan silme düğmesi yoktur. Erişim bilgilerini sakla ve sunucudan silinmesi için site sahibiyle iletişime geç. Ralli ayarlarından Discord bağlantısını kaldırabilirsin. Başkalarıyla paylaşılan kopyalar kalabilir."],
      ["İttifak Kartı ve ödeme", "Ödeme sayfasını Stripe barındırır ve ödeme verilerini doğrudan alır. Sitenin Worker'ı, kartı oluşturmak için ödeme oturumu kimliğini ve ödeme durumunu kullanır. Kart kaydı oturum kimliğini, varsa ittifak adını, kart türünü ve oluşturulma tarihini içerir. Kart anahtarı ve bulut düzenleme belirteçleri tarayıcıda, erişim denetimleri için bunların özetleri sunucuda saklanır. Kodda geçici kart alma kayıtları normalde 20 dakika sonunda sona erer (ayarlanabilir). Kalıcı kart, kadro veya webhook kayıtları için depoda otomatik sona erme süresi tanımlanmamıştır. Sağlayıcıların gerçek saklama süreleri ve işletim günlükleri yayımdan önce doğrulanmalıdır."],
      ["Site ziyaretleri ve harici hizmetler", "Site, sayfa ziyaretlerini ölçmek için GoatCounter'ı ve yazı tipleri için Google Fonts'u yükler. Ana uygulama bölüm yolunu ve sayfa başlığını GoatCounter'a gönderir; sabit rehberler standart sayacı yükler. Kaynak istekleri sırasında sağlayıcılar ve barındırma hizmetleri IP adresi ve tarayıcı bilgisi gibi ağ verilerini alabilir. Resmî Hediye Kodu Merkezi, Ko-fi ve Stripe gibi harici bağlantılar kendi gizlilik politikaları olan hizmetlere yönlendirir. Bu taslak reklam kodu eklemez veya takibi değiştirmez. Gerçek analiz ayarları, günlükler ve saklama süreleri henüz doğrulanmamıştır."],
      ["Reklam (bu taslakla etkinleştirilmez)", "Google AdSense etkinleştirilmeden önce site sahibi reklam verilerini ve alıcılarını belirlemeli, bu bildirimi güncellemeli ve gerekli rıza kontrollerini uygulamalıdır. Reklamlar üçüncü taraf çerezlerini, IP adreslerini, web işaretçilerini ve diğer tanımlayıcıları kullanabilir. Bu bir hazırlık notudur; reklamların hâlihazırda gösterildiğini belirtmez. Rıza gerektiren reklamlar sunulmadan önce kabul etme, reddetme, tercihleri yönetme ve rızayı geri çekme mekanizması bulunmalıdır."],
      ["Seçeneklerin ve taleplerin", "Yerel site verilerini tarayıcı ayarlarından kaldırabilir, önce kaydetmek istediğin planları dışa aktarabilirsin. Bulutta veya sağlayıcılarda tutulan kayıtlara erişim, düzeltme, silme veya diğer gizlilik talepleri için site sahibiyle iletişime geç. Hakların kapsamı ve nasıl kullanılacağı ilgili hukuka göre doğrulanmalıdır. Kart anahtarını, düzenleme belirteçlerini, ödeme bilgilerini, başka oyuncuların gerçek kişisel bilgilerini veya Discord webhook URL'lerini herkese açık taleplerde paylaşma."],
    ],
    contact: "İletişim ve gizlilik talepleri",
    missing: "YAYIMDAN ÖNCE SİTE SAHİBİ DOĞRULAMALI: veri sorumlusunun yasal kimliği ve gerekli iletişim/adres bilgileri; çalışan özel destek/gizlilik iletişim kanalı; fiilî saklama süreleri, alıcılar, aktarımlar, hukuki dayanaklar, geçerli haklar ve denetim makamı; yürürlük tarihi. Doğrulanmış iletişim kanalı sağlanana kadar hassas bilgi gönderme.",
    sources: "Sağlayıcı bilgileri",
  },
};
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const privacyFooter = l => {
  const x = privacyLinks[l], u = path(l);
  return `<nav class="privacy-links" aria-label="${esc(x.nav)}"><a href="${u}">${esc(x.privacy)}</a><a href="${u}#contact">${esc(x.contact)}</a></nav>`;
};
export const privacyFooterCSS = ".privacy-links{display:flex;flex-wrap:wrap;gap:0 16px}.privacy-links a{display:inline-flex;align-items:center;min-height:44px;text-decoration:underline}";
function privacyPage(l) {
  const t = words[l];
  return `<!DOCTYPE html>
<!-- DRAFT: generated by build/privacy.mjs; owner review required before publication. -->
<html lang="${l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(t.title)}</title>
<link rel="canonical" href="https://wosguide.org${path(l)}">
${langs.map(k => `<link rel="alternate" hreflang="${k}" href="https://wosguide.org${path(k)}">`).join("\n")}
<style>
:root{color-scheme:dark;--bg:#0b3550;--ink:#f1f9fc;--accent:#9ad8f7}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,sans-serif;overflow-wrap:anywhere}
main,header,footer{max-width:760px;margin:auto;padding:16px}h1{font-size:clamp(26px,6vw,36px);line-height:1.2}
h2{font-size:21px;line-height:1.3;margin-top:28px}a{color:var(--accent);text-decoration:underline}a:focus-visible{outline:3px solid #ff9a5c;outline-offset:3px}
nav{display:flex;flex-wrap:wrap;gap:0 16px}nav a{min-height:44px;display:inline-flex;align-items:center}
.draft{padding:16px;border:2px solid #ff9a5c;border-radius:12px;background:#17496a}footer li a{display:inline-block;padding:8px 0}
</style>
</head>
<body>
<header><nav aria-label="${esc(t.language)}"><a href="${l === "en" ? "/" : "/" + l + "/"}">WOS Guide · ${esc(t.home)}</a>${langs.map(k => `<a href="${path(k)}" hreflang="${k}" lang="${k}"${k === l ? ' aria-current="page"' : ""}>${k.toUpperCase()}</a>`).join("")}</nav></header>
<main><h1>${esc(t.heading)}</h1>
<p class="draft"><strong>${esc(t.draft)}</strong></p>
${t.sections.map(([h,p]) => `<section><h2>${esc(h)}</h2><p>${esc(p)}</p></section>`).join("\n")}
<section id="contact"><h2>${esc(t.contact)}</h2><p class="draft">${esc(t.missing)}</p></section>
</main><footer><h2>${esc(t.sources)}</h2><ul><li><a href="https://www.goatcounter.com/help/privacy">GoatCounter</a></li><li><a href="https://policies.google.com/privacy">Google</a></li><li><a href="https://www.cloudflare.com/privacypolicy/">Cloudflare</a></li><li><a href="https://stripe.com/privacy">Stripe</a></li><li><a href="https://discord.com/privacy">Discord</a></li><li><a href="https://more.ko-fi.com/privacy/">Ko-fi</a></li></ul></footer>
</body></html>
`;
}
export const privacyPages = () => langs.map(l => [path(l).slice(1) + "index.html", privacyPage(l)]);
