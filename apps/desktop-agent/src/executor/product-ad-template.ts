export interface ProductAdScriptInput {
  badge?: string;
  hookTitle?: string;
  productName?: string;
  subtitle?: string;
  oldPrice?: string;
  newPrice?: string;
  discountLabel?: string;
  features?: string[];
  ctaHeadline?: string;
  ctaText?: string;
  brandName?: string;
  website?: string;
  accentColor?: string;
  productImage?: string;
  showBadge?: boolean;
  showBrandHeader?: boolean;
  showPrice?: boolean;
  showDiscount?: boolean;
  showFeatures?: boolean;
  showCtaButton?: boolean;
  showWebsite?: boolean;
}

/**
 * Self-contained 1080x1920 (9:16) 10-second vertical Reel HTML template mirroring ProductAd10s.tsx.
 * Exposes `window.__setFrame(frame)` (0..299 at 30fps) for deterministic, zero-network rendering
 * inside an isolated Chrome/Edge instance on the user's PC.
 */
export function buildProductAdHtml(script: ProductAdScriptInput, logoDataUri?: string): string {
  const safeJson = JSON.stringify({
    badge: script.badge ?? '🔥 عرض لفترة محدودة',
    hookTitle: script.hookTitle ?? 'عرض مميز اليوم!',
    productName: script.productName ?? 'منتج مميز',
    subtitle: script.subtitle ?? 'جودة عالية وتصميم أنيق',
    oldPrice: script.oldPrice ?? '',
    newPrice: script.newPrice ?? '',
    discountLabel: script.discountLabel ?? '',
    features: Array.isArray(script.features) ? script.features.slice(0, 3) : [],
    ctaHeadline: script.ctaHeadline ?? 'لا تفوّت العرض قبل نفاذ الكمية!',
    ctaText: script.ctaText ?? 'اطلب الآن عبر واتساب',
    brandName: script.brandName ?? 'QuazLink Store',
    website: script.website ?? 'app.quazlink.site',
    accentColor:
      typeof script.accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(script.accentColor)
        ? script.accentColor
        : '#10b981',
    productImage: script.productImage || '',
    logoDataUri: logoDataUri || '',
    showBadge: script.showBadge !== false,
    showBrandHeader: script.showBrandHeader !== false,
    showPrice: script.showPrice !== false,
    showDiscount: script.showDiscount !== false,
    showFeatures: script.showFeatures !== false,
    showCtaButton: script.showCtaButton !== false,
    showWebsite: script.showWebsite !== false,
  }).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px;
    height: 1920px;
    overflow: hidden;
    background: #070b14;
    font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
    color: #fff;
  }
  #stage {
    position: relative;
    width: 1080px;
    height: 1920px;
    overflow: hidden;
    background: radial-gradient(circle at 50% 35%, #111a2e 0%, #070b14 70%, #04060b 100%);
  }
  .glow {
    position: absolute;
    width: 900px;
    height: 900px;
    border-radius: 50%;
    filter: blur(110px);
    opacity: 0.28;
    pointer-events: none;
    transform: translate(-50%, -50%);
  }
  .grid-bg {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
    background-size: 72px 72px;
    opacity: 0.55;
  }
  .brand-header {
    position: absolute;
    top: 72px;
    left: 64px;
    right: 64px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    z-index: 20;
  }
  .brand-pill {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 8px 22px 8px 10px;
    border-radius: 22px;
    background: rgba(10, 15, 28, 0.72);
    border: 1.5px solid rgba(255,255,255,0.14);
    font-size: 32px;
    font-weight: 800;
    box-shadow: 0 12px 30px rgba(0,0,0,0.4);
  }
  .brand-logo {
    width: 68px;
    height: 68px;
    border-radius: 14px;
    object-fit: contain;
    background: transparent;
    flex-shrink: 0;
  }
  .cta-logo {
    width: 240px;
    height: 240px;
    object-fit: contain;
    margin: 0 auto 36px;
    display: block;
    border-radius: 36px;
    filter: drop-shadow(0 18px 46px rgba(0,0,0,0.65));
  }
  .badge-pill {
    padding: 14px 28px;
    border-radius: 999px;
    font-size: 28px;
    font-weight: 800;
    color: #071018;
    box-shadow: 0 12px 32px rgba(0,0,0,0.35);
  }
  .scene {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 160px 64px 120px;
    z-index: 10;
  }
  /* Scene 1: Hook */
  .hook-img-wrap {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }
  .hook-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    filter: brightness(0.42) saturate(1.15);
  }
  .hook-overlay {
    position: relative;
    z-index: 5;
    text-align: center;
    max-width: 920px;
  }
  .hook-title {
    font-size: 86px;
    font-weight: 900;
    line-height: 1.24;
    text-shadow: 0 18px 48px rgba(0,0,0,0.75);
  }
  .hook-sub {
    margin-top: 28px;
    font-size: 38px;
    font-weight: 600;
    color: rgba(255,255,255,0.88);
  }
  /* Scene 2: Product Showcase */
  .card {
    width: 940px;
    border-radius: 44px;
    background: rgba(15, 23, 42, 0.84);
    border: 2px solid rgba(255,255,255,0.14);
    box-shadow: 0 40px 100px rgba(0,0,0,0.65);
    overflow: hidden;
  }
  .card-media {
    position: relative;
    width: 100%;
    height: 760px;
    overflow: hidden;
    background: #0d1424;
  }
  .card-media img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .discount-tag {
    position: absolute;
    top: 32px;
    right: 32px;
    padding: 16px 32px;
    border-radius: 22px;
    font-size: 38px;
    font-weight: 900;
    color: #071018;
    box-shadow: 0 16px 36px rgba(0,0,0,0.45);
  }
  .card-body {
    padding: 44px 48px 50px;
    text-align: center;
  }
  .product-name {
    font-size: 52px;
    font-weight: 900;
    line-height: 1.28;
    margin-bottom: 16px;
  }
  .product-sub {
    font-size: 30px;
    color: rgba(255,255,255,0.78);
    margin-bottom: 30px;
  }
  .price-row {
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 28px;
    margin-bottom: 28px;
  }
  .new-price {
    font-size: 68px;
    font-weight: 900;
  }
  .old-price {
    font-size: 38px;
    color: rgba(255,255,255,0.5);
    text-decoration: line-through;
  }
  .features {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 16px;
  }
  .feat-chip {
    padding: 14px 26px;
    border-radius: 999px;
    background: rgba(255,255,255,0.08);
    border: 1.5px solid rgba(255,255,255,0.14);
    font-size: 28px;
    font-weight: 700;
  }
  /* Scene 3: CTA */
  .cta-wrap {
    text-align: center;
    max-width: 900px;
  }
  .cta-headline {
    font-size: 74px;
    font-weight: 900;
    line-height: 1.28;
    margin-bottom: 44px;
  }
  .cta-btn {
    display: inline-block;
    padding: 30px 68px;
    border-radius: 999px;
    font-size: 46px;
    font-weight: 900;
    color: #071018;
    box-shadow: 0 24px 64px rgba(0,0,0,0.5);
  }
  .cta-site {
    margin-top: 38px;
    font-size: 32px;
    font-weight: 700;
    color: rgba(255,255,255,0.75);
    letter-spacing: 0.5px;
  }
  .progress-bar {
    position: absolute;
    bottom: 0;
    left: 0;
    height: 12px;
    z-index: 30;
  }
</style>
</head>
<body>
<div id="stage">
  <div class="grid-bg"></div>
  <div id="glow" class="glow"></div>

  <div id="brandHeader" class="brand-header">
    <div id="brandPill" class="brand-pill">
      <img id="brandLogo" class="brand-logo" alt="" style="display:none" />
      <span id="brandName"></span>
    </div>
    <div id="badgePill" class="badge-pill"></div>
  </div>

  <div id="scene1" class="scene">
    <div class="hook-img-wrap">
      <img id="hookImg" class="hook-img" alt="" />
    </div>
    <div id="hookOverlay" class="hook-overlay">
      <div id="hookTitle" class="hook-title"></div>
      <div id="hookSub" class="hook-sub"></div>
    </div>
  </div>

  <div id="scene2" class="scene">
    <div id="card" class="card">
      <div class="card-media">
        <img id="productImg" alt="" />
        <div id="discountTag" class="discount-tag"></div>
      </div>
      <div class="card-body">
        <div id="productName" class="product-name"></div>
        <div id="productSub" class="product-sub"></div>
        <div id="priceRow" class="price-row">
          <div id="newPrice" class="new-price"></div>
          <div id="oldPrice" class="old-price"></div>
        </div>
        <div id="features" class="features"></div>
      </div>
    </div>
  </div>

  <div id="scene3" class="scene">
    <div id="ctaWrap" class="cta-wrap">
      <img id="ctaLogo" class="cta-logo" alt="" style="display:none" />
      <div id="ctaHeadline" class="cta-headline"></div>
      <div id="ctaBtn" class="cta-btn"></div>
      <div id="ctaSite" class="cta-site"></div>
    </div>
  </div>

  <div id="progressBar" class="progress-bar"></div>
</div>
<script>
  const S = ${safeJson};
  const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * clamp(t);
  const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);

  const glow = document.getElementById('glow');
  glow.style.background = S.accentColor;
  document.getElementById('badgePill').style.background = S.accentColor;
  document.getElementById('discountTag').style.background = S.accentColor;
  document.getElementById('newPrice').style.color = S.accentColor;
  document.getElementById('ctaBtn').style.background = S.accentColor;
  document.getElementById('progressBar').style.background = S.accentColor;

  document.getElementById('brandName').textContent = S.brandName;
  if (S.logoDataUri) {
    const logo = document.getElementById('brandLogo');
    logo.src = S.logoDataUri;
    logo.style.display = 'block';
    const ctaLogo = document.getElementById('ctaLogo');
    ctaLogo.src = S.logoDataUri;
    ctaLogo.style.display = 'block';
  }
  if (!S.showBrandHeader) document.getElementById('brandPill').style.display = 'none';
  if (!S.showBadge || !S.badge) {
    document.getElementById('badgePill').style.display = 'none';
  } else {
    document.getElementById('badgePill').textContent = S.badge;
  }

  document.getElementById('hookTitle').textContent = S.hookTitle;
  document.getElementById('hookSub').textContent = S.subtitle;
  document.getElementById('productName').textContent = S.productName;
  document.getElementById('productSub').textContent = S.subtitle;
  document.getElementById('ctaHeadline').textContent = S.ctaHeadline;
  document.getElementById('ctaBtn').textContent = S.ctaText;
  document.getElementById('ctaSite').textContent = S.website;

  if (S.productImage) {
    document.getElementById('hookImg').src = S.productImage;
    document.getElementById('productImg').src = S.productImage;
  } else {
    document.getElementById('hookImg').style.display = 'none';
    document.getElementById('productImg').style.display = 'none';
  }

  if (!S.showDiscount || !S.discountLabel) {
    document.getElementById('discountTag').style.display = 'none';
  } else {
    document.getElementById('discountTag').textContent = S.discountLabel;
  }

  if (!S.showPrice || (!S.newPrice && !S.oldPrice)) {
    document.getElementById('priceRow').style.display = 'none';
  } else {
    document.getElementById('newPrice').textContent = S.newPrice;
    if (S.showDiscount && S.oldPrice) {
      document.getElementById('oldPrice').textContent = S.oldPrice;
    } else {
      document.getElementById('oldPrice').style.display = 'none';
    }
  }

  const featsEl = document.getElementById('features');
  if (!S.showFeatures || !S.features.length) {
    featsEl.style.display = 'none';
  } else {
    S.features.forEach((f) => {
      const chip = document.createElement('div');
      chip.className = 'feat-chip';
      chip.textContent = f;
      featsEl.appendChild(chip);
    });
  }

  if (!S.showCtaButton) document.getElementById('ctaBtn').style.display = 'none';
  if (!S.showWebsite) document.getElementById('ctaSite').style.display = 'none';

  window.__setFrame = (frame) => {
    const tGlow = frame / 300;
    glow.style.left = lerp(18, 82, tGlow) + '%';
    glow.style.top = lerp(22, 74, tGlow) + '%';
    document.getElementById('progressBar').style.width = lerp(0, 1080, tGlow) + 'px';

    // Scene 1: Hook (0..78)
    const s1In = easeOut(frame / 14);
    const s1Out = 1 - clamp((frame - 64) / 14);
    const s1Op = Math.min(s1In, s1Out);
    const s1 = document.getElementById('scene1');
    s1.style.opacity = s1Op.toFixed(3);
    s1.style.display = s1Op > 0.005 ? 'flex' : 'none';
    document.getElementById('hookImg').style.transform = 'scale(' + lerp(1.02, 1.14, frame / 82).toFixed(4) + ')';
    document.getElementById('hookOverlay').style.transform = 'translateY(' + lerp(60, 0, s1In).toFixed(1) + 'px)';

    // Scene 2: Product Showcase (66..226)
    const s2In = easeOut((frame - 66) / 18);
    const s2Out = 1 - clamp((frame - 208) / 16);
    const s2Op = Math.min(s2In, s2Out);
    const s2 = document.getElementById('scene2');
    s2.style.opacity = s2Op.toFixed(3);
    s2.style.display = s2Op > 0.005 ? 'flex' : 'none';
    document.getElementById('card').style.transform =
      'translateY(' + lerp(110, 0, s2In).toFixed(1) + 'px) scale(' + lerp(0.94, 1, s2In).toFixed(4) + ')';
    document.getElementById('productImg').style.transform =
      'scale(' + lerp(1.0, 1.09, (frame - 66) / 160).toFixed(4) + ')';

    // Scene 3: CTA Finale (214..300)
    const s3In = easeOut((frame - 214) / 18);
    const s3 = document.getElementById('scene3');
    s3.style.opacity = s3In.toFixed(3);
    s3.style.display = s3In > 0.005 ? 'flex' : 'none';
    const pulse = frame > 236 ? 1 + Math.sin((frame - 236) * 0.22) * 0.035 : 1;
    document.getElementById('ctaWrap').style.transform = 'translateY(' + lerp(80, 0, s3In).toFixed(1) + 'px)';
    document.getElementById('ctaBtn').style.transform = 'scale(' + pulse.toFixed(4) + ')';
    // Hide small top-right brand pill during Scene 3 so the big centered logo owns the finale
    if (S.showBrandHeader) {
      document.getElementById('brandPill').style.opacity = s3In > 0.2 ? '0' : '1';
    }
  };

  window.__setFrame(0);
</script>
</body>
</html>`;
}
