import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  DownloadSimple,
  Image as ImageIcon,
  QrCode,
  Sparkle,
  Trash,
  UploadSimple,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";

type PosterBrand = "dual" | "sphera" | "campus";
type PosterRatio = "4:5" | "9:16" | "16:9" | "1:1";
type PosterTheme = "dark" | "ivory";

interface PosterField {
  key: string;
  label: string;
  value: string;
}

interface PosterTemplate {
  id: "newYear2027" | "campusFlyer" | "storyPromo" | "arenaChallenge" | "launchBanner" | "ambassador";
  name: string;
  meta: string;
  defaultBrand: PosterBrand;
  defaultRatio: PosterRatio;
  defaultTheme: PosterTheme;
  defaultQrEnabled: boolean;
  defaultQrUrl: string;
  fields: PosterField[];
}

const RATIOS: Record<PosterRatio, { w: number; h: number; label: string; hint: string }> = {
  "4:5": { w: 1600, h: 2000, label: "4:5", hint: "Affiche / Post" },
  "9:16": { w: 1080, h: 1920, label: "9:16", hint: "Statut WA / Story" },
  "16:9": { w: 1920, h: 1080, label: "16:9", hint: "LinkedIn / X" },
  "1:1": { w: 1600, h: 1600, label: "1:1", hint: "Carré IG / FB" },
};

const POSTER_TEMPLATES: PosterTemplate[] = [
  {
    id: "newYear2027",
    name: "🎉 Bonne Année 2027 · Commu",
    meta: "Vœux officiels CampusSphere × Sphera",
    defaultBrand: "dual",
    defaultRatio: "4:5",
    defaultTheme: "dark",
    defaultQrEnabled: true,
    defaultQrUrl: "https://sphera.campussphere.app/download?ref=NEWYEAR_2027&utm_source=whatsapp",
    fields: [
      { key: "badge", label: "Badge haut", value: "BONNE ANNÉE 2027 · COMMUNAUTÉ" },
      { key: "yearBig", label: "Chiffre filigrane", value: "2027" },
      { key: "title", label: "Titre principal", value: "BONNE ANNÉE 2027. ZÉRO NUIT BLANCHE." },
      {
        key: "subtitle",
        label: "Message communauté",
        value:
          "Merci de faire partie de l'aventure. Cette année, on passe un cap : CampusSphere & Sphera v3.0 t'accompagnent jusqu'à la réussite de tous tes examens.",
      },
      { key: "highlight", label: "Bandeau promesse", value: "Objectif 2027 : Réussir ta SN, tes partiels & tes concours" },
      { key: "cta", label: "Appel à l'action", value: "sphera.campussphere.app" },
      { key: "footer", label: "Signature bas", value: "Fait avec passion à Douala • CampusSphere × Sphera v3.0" },
    ],
  },
  {
    id: "campusFlyer",
    name: "📄 Flyer Campus A5 (QR Auto)",
    meta: "Imprimable amphi + WhatsApp",
    defaultBrand: "sphera",
    defaultRatio: "4:5",
    defaultTheme: "dark",
    defaultQrEnabled: true,
    defaultQrUrl: "https://sphera.campussphere.app/download?ref=FLYER_CAMPUS&utm_source=campus",
    fields: [
      { key: "badge", label: "Badge haut", value: "SPHERA v3.0 · 100 % GRATUIT" },
      { key: "title", label: "Titre choc", value: "SACHE CE QUI TOMBE À L'EXAMEN." },
      {
        key: "subtitle",
        label: "Sous-titre",
        value: "Sphera croise tes cours & anciennes épreuves : Radar d'Examen, Fiches, Quiz, Voix & Podcasts hors-ligne.",
      },
      { key: "bullet1", label: "Point clé 1", value: "10 générations offertes / semaine" },
      { key: "bullet2", label: "Point clé 2", value: "Android, iPhone & Web • Hors-ligne" },
      { key: "cta", label: "Bouton CTA", value: "sphera.campussphere.app/download" },
      { key: "qrLabel", label: "Texte sous QR", value: "SCANNE POUR TÉLÉCHARGER" },
    ],
  },
  {
    id: "storyPromo",
    name: "📱 Story WhatsApp / TikTok",
    meta: "Zone basse libre pour sticker lien",
    defaultBrand: "sphera",
    defaultRatio: "9:16",
    defaultTheme: "dark",
    defaultQrEnabled: false,
    defaultQrUrl: "https://sphera.campussphere.app/download?ref=STORY_WA",
    fields: [
      { key: "badge", label: "Badge haut", value: "APP ÉTUDIANTE GRATUITE" },
      { key: "title", label: "Titre choc", value: "TON COMPAGNON IA PAR MATIÈRE." },
      {
        key: "subtitle",
        label: "Sous-titre",
        value: "Importe tes cours & annales ou parle-lui à la voix : Radar d'Examen, Fiches, Quiz & Podcasts taxi.",
      },
      { key: "bullet1", label: "Info pratique", value: "10 générations / sem + 3 bonus par ami invité" },
      { key: "cta", label: "Bouton CTA", value: "Essayer sur sphera.campussphere.app" },
    ],
  },
  {
    id: "arenaChallenge",
    name: "⚡ Défi Sphera Arena v2 (60s)",
    meta: "Annonce tournoi 48h WhatsApp",
    defaultBrand: "sphera",
    defaultRatio: "4:5",
    defaultTheme: "dark",
    defaultQrEnabled: true,
    defaultQrUrl: "https://sphera.campussphere.app/sphera-live?ref=ARENA_48H",
    fields: [
      { key: "badge", label: "Badge haut", value: "SPHERA ARENA v2 · DÉFI 48H" },
      { key: "title", label: "Titre choc", value: "60 SECONDES POUR BATTRE TA PROMO." },
      {
        key: "subtitle",
        label: "Description",
        value: "Rejoins le défi sans créer de compte, grimpe sur le podium et comprends tes erreurs en 1 clic.",
      },
      { key: "prize", label: "Lot / Récompense", value: "🏆 Lot #1 Podium : 2 000 FCFA de data" },
      { key: "dateInfo", label: "Fin du défi", value: "Clôture du classement : Samedi 20h00" },
      { key: "cta", label: "Lien direct", value: "sphera.campussphere.app/sphera-live" },
      { key: "qrLabel", label: "Texte sous QR", value: "SCANNE POUR JOUER" },
    ],
  },
  {
    id: "launchBanner",
    name: "🚀 Bannière LinkedIn / X / PH",
    meta: "Composition 2 colonnes paysage",
    defaultBrand: "sphera",
    defaultRatio: "16:9",
    defaultTheme: "dark",
    defaultQrEnabled: false,
    defaultQrUrl: "https://sphera.campussphere.app/demo?ref=FOUNDER_LI",
    fields: [
      { key: "badge", label: "Badge haut", value: "SPHERA BY CAMPUSSPHERE · v3.0" },
      { key: "title", label: "Titre", value: "L'IA qui connaît toute ta matière. Jusqu'au jour J." },
      {
        key: "subtitle",
        label: "Sous-titre",
        value: "Matières 360° • Radar d'Examen • Chat vocal • Annales corrigées • Podcasts hors-ligne • Arena 48h",
      },
      { key: "bullet1", label: "Info pratique", value: "Android, iPhone & Web • 10 générations gratuites / semaine" },
      { key: "cta", label: "Bouton CTA", value: "Tester la démo : sphera.campussphere.app/demo" },
    ],
  },
  {
    id: "ambassador",
    name: "🎁 Parrainage / Ambassadeur",
    meta: "Lien & QR code perso par ambassadeur",
    defaultBrand: "campus",
    defaultRatio: "1:1",
    defaultTheme: "dark",
    defaultQrEnabled: true,
    defaultQrUrl: "https://sphera.campussphere.app/download?ref=AMBASSADOR",
    fields: [
      { key: "badge", label: "Badge haut", value: "PROGRAMME CAMPUS AMBASSADORS" },
      { key: "title", label: "Titre", value: "REPRÉSENTE CAMPUSSPHERE & SPHERA." },
      {
        key: "subtitle",
        label: "Sous-titre",
        value: "Aide ta promo à réussir la SN et les partiels avec ton lien personnel + bonus permanents.",
      },
      { key: "bullet1", label: "Avantages", value: "+3 générations par ami • Badge officiel • Accès anticipé" },
      { key: "cta", label: "Appel à l'action", value: "contact@campussphere.app" },
      { key: "qrLabel", label: "Texte sous QR", value: "MON LIEN OFFICIEL" },
    ],
  },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string,
): string[] {
  ctx.save();
  ctx.font = font;
  const words = (text || "").trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  ctx.restore();
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function PosterStudio() {
  const { toast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [templateId, setTemplateId] = useState<PosterTemplate["id"]>("newYear2027");
  const template = useMemo(
    () => POSTER_TEMPLATES.find((t) => t.id === templateId) ?? POSTER_TEMPLATES[0],
    [templateId],
  );

  const [brand, setBrand] = useState<PosterBrand>(template.defaultBrand);
  const [ratio, setRatio] = useState<PosterRatio>(template.defaultRatio);
  const [theme, setTheme] = useState<PosterTheme>(template.defaultTheme);
  const [qrEnabled, setQrEnabled] = useState<boolean>(template.defaultQrEnabled);
  const [qrUrl, setQrUrl] = useState<string>(template.defaultQrUrl);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(template.fields.map((f) => [f.key, f.value])),
  );

  const [spheraLogo, setSpheraLogo] = useState<HTMLImageElement | null>(null);
  const [csLogo, setCsLogo] = useState<HTMLImageElement | null>(null);
  const [customVisual, setCustomVisual] = useState<HTMLImageElement | null>(null);
  const [customVisualName, setCustomVisualName] = useState<string>("");
  const [qrImg, setQrImg] = useState<HTMLImageElement | null>(null);

  // Load real brand logos once (same-origin from /public)
  useEffect(() => {
    let active = true;
    void Promise.all([
      loadImage("/icons/sphera-ring-icon.png"),
      loadImage("/cs-app-icon.png"),
    ]).then(([sp, cs]) => {
      if (!active) return;
      setSpheraLogo(sp);
      setCsLogo(cs);
    });
    return () => {
      active = false;
    };
  }, []);

  // Generate crisp real scannable QR code whenever qrUrl / qrEnabled changes
  useEffect(() => {
    if (!qrEnabled || !qrUrl.trim()) {
      setQrImg(null);
      return;
    }
    let active = true;
    void QRCode.toDataURL(qrUrl.trim(), {
      width: 520,
      margin: 2,
      color: { dark: "#090B0D", light: "#FFFFFF" },
      errorCorrectionLevel: "M",
    })
      .then((dataUrl) => loadImage(dataUrl))
      .then((img) => {
        if (active) setQrImg(img);
      })
      .catch(() => {
        if (active) setQrImg(null);
      });
    return () => {
      active = false;
    };
  }, [qrEnabled, qrUrl]);

  const selectTemplate = (next: PosterTemplate) => {
    setTemplateId(next.id);
    setBrand(next.defaultBrand);
    setRatio(next.defaultRatio);
    setTheme(next.defaultTheme);
    setQrEnabled(next.defaultQrEnabled);
    setQrUrl(next.defaultQrUrl);
    setValues(Object.fromEntries(next.fields.map((f) => [f.key, f.value])));
  };

  const handleUploadVisual = (file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      void loadImage(dataUrl).then((img) => {
        setCustomVisual(img);
        setCustomVisualName(file.name);
      });
    };
    reader.readAsDataURL(file);
  };

  // Render high-res poster to canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { w: W, h: H } = RATIOS[ratio];
    canvas.width = W;
    canvas.height = H;

    const isDark = theme === "dark";
    const isLandscape = W > H;
    const isStory = ratio === "9:16";
    const accent = brand === "campus" ? "#FF9800" : "#22C55E";
    const accentBright = brand === "campus" ? "#FFB74D" : "#4ADE80";
    const accentRgb = brand === "campus" ? "255, 152, 0" : "34, 197, 94";
    const secondAccentRgb = brand === "dual" ? "255, 152, 0" : accentRgb;

    const bgColor = isDark ? "#090B0D" : "#F5F3EC";
    const surfaceColor = isDark ? "#14171C" : "#FFFFFF";
    const borderColor = isDark ? "rgba(255,255,255,0.10)" : "rgba(9,11,13,0.10)";
    const textMain = isDark ? "#F8FAFC" : "#090B0D";
    const textMuted = isDark ? "#9CA3AF" : "#4B5563";

    // 1. Background
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, W, H);

    // Subtle architectural grid
    const gridStep = Math.round(Math.min(W, H) / 14);
    ctx.strokeStyle = isDark ? "rgba(255,255,255,0.032)" : "rgba(9,11,13,0.045)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = (W % gridStep) / 2; x < W; x += gridStep) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let y = (H % gridStep) / 2; y < H; y += gridStep) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();

    // Ambient volumetric glows
    const g1 = ctx.createRadialGradient(W * 0.22, H * 0.18, 20, W * 0.22, H * 0.18, Math.max(W, H) * 0.65);
    g1.addColorStop(0, `rgba(${accentRgb}, ${isDark ? 0.22 : 0.12})`);
    g1.addColorStop(1, `rgba(${accentRgb}, 0)`);
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W * 0.82, H * 0.82, 20, W * 0.82, H * 0.82, Math.max(W, H) * 0.6);
    g2.addColorStop(0, `rgba(${secondAccentRgb}, ${isDark ? 0.18 : 0.10})`);
    g2.addColorStop(1, `rgba(${secondAccentRgb}, 0)`);
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    const pad = isLandscape ? 92 : isStory ? 76 : 96;

    // Helper: draw brand header bar
    const drawBrandHeader = (yPos: number) => {
      let curX = pad;
      const logoSize = isLandscape ? 54 : 62;
      if ((brand === "dual" || brand === "campus") && csLogo) {
        ctx.drawImage(csLogo, curX, yPos - logoSize / 2, logoSize, logoSize);
        curX += logoSize + 16;
      }
      if (brand === "dual") {
        ctx.fillStyle = textMuted;
        ctx.font = '700 26px "Space Grotesk", "Manrope", sans-serif';
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText("×", curX, yPos + 1);
        curX += 30;
      }
      if ((brand === "dual" || brand === "sphera") && spheraLogo) {
        ctx.drawImage(spheraLogo, curX, yPos - logoSize / 2, logoSize, logoSize);
        curX += logoSize + 18;
      }
      ctx.fillStyle = textMain;
      ctx.font = `800 ${isLandscape ? 30 : 34}px "Space Grotesk", "Manrope", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const brandLabel =
        brand === "dual" ? "CampusSphere × Sphera" : brand === "campus" ? "CampusSphere" : "Sphera";
      ctx.fillText(brandLabel, curX, yPos + 2);

      // Right badge
      const badgeText = values.badge || "";
      if (badgeText) {
        ctx.font = `700 ${isLandscape ? 20 : 21}px "JetBrains Mono", monospace`;
        const bw = ctx.measureText(badgeText).width + 40;
        const bh = 46;
        const bx = W - pad - bw;
        const by = yPos - bh / 2;
        drawRoundedRect(ctx, bx, by, bw, bh, 999);
        ctx.fillStyle = `rgba(${accentRgb}, ${isDark ? 0.14 : 0.12})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(${accentRgb}, 0.50)`;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = isDark ? accentBright : accent;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(badgeText, bx + bw / 2, yPos + 1);
      }
    };

    // Helper: draw QR block
    const drawQrBox = (x: number, y: number, size: number, label?: string) => {
      if (!qrEnabled || !qrImg) return;
      drawRoundedRect(ctx, x, y, size, size, 24);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.stroke();
      const inset = 14;
      ctx.drawImage(qrImg, x + inset, y + inset, size - inset * 2, size - inset * 2);
      if (label) {
        ctx.fillStyle = textMuted;
        ctx.font = '700 18px "JetBrains Mono", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(label, x + size / 2, y + size + 12);
      }
    };

    // Helper: draw CTA pill
    const drawCtaPill = (text: string, x: number, y: number, align: "left" | "center" = "left") => {
      ctx.font = `800 ${isLandscape ? 28 : 30}px "Space Grotesk", "Manrope", sans-serif`;
      const tw = ctx.measureText(text).width;
      const bw = Math.min(W - pad * 2, tw + 74);
      const bh = 78;
      const bx = align === "center" ? x - bw / 2 : x;
      ctx.save();
      ctx.shadowColor = `rgba(${accentRgb}, 0.35)`;
      ctx.shadowBlur = 28;
      drawRoundedRect(ctx, bx, y, bw, bh, 999);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = "#061108";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, bx + bw / 2, y + bh / 2 + 1);
      return { bw, bh };
    };

    // Helper: draw uploaded visual centered in box (preserve aspect ratio)
    const drawVisualInBox = (x: number, y: number, boxW: number, boxH: number) => {
      if (!customVisual) return false;
      const scale = Math.min(boxW / customVisual.width, boxH / customVisual.height);
      const dw = customVisual.width * scale;
      const dh = customVisual.height * scale;
      const dx = x + (boxW - dw) / 2;
      const dy = y + (boxH - dh) / 2;
      ctx.save();
      ctx.shadowColor = `rgba(${accentRgb}, 0.25)`;
      ctx.shadowBlur = 50;
      ctx.drawImage(customVisual, dx, dy, dw, dh);
      ctx.restore();
      return true;
    };

    // ─── SPECIAL LAYOUT 1: BONNE ANNÉE 2027 COMMUNAUTÉ ───
    if (template.id === "newYear2027") {
      // Celebratory minimal geometric sparkles (editorial, zero cheesy clipart)
      const sparkles = [
        { x: 0.14, y: 0.26, r: 6, col: "#F59E0B" },
        { x: 0.86, y: 0.22, r: 8, col: "#22C55E" },
        { x: 0.78, y: 0.34, r: 4, col: "#F5F3EC" },
        { x: 0.20, y: 0.72, r: 5, col: "#FF9800" },
        { x: 0.88, y: 0.62, r: 6, col: "#4ADE80" },
        { x: 0.50, y: 0.16, r: 4, col: "#F59E0B" },
        { x: 0.11, y: 0.48, r: 5, col: "#4ADE80" },
      ];
      sparkles.forEach((sp) => {
        const sx = W * sp.x;
        const sy = H * sp.y;
        ctx.save();
        ctx.fillStyle = sp.col;
        ctx.globalAlpha = isDark ? 0.75 : 0.55;
        ctx.beginPath();
        // 4-point star diamond
        ctx.moveTo(sx, sy - sp.r * 2.1);
        ctx.quadraticCurveTo(sx, sy, sx + sp.r * 2.1, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy + sp.r * 2.1);
        ctx.quadraticCurveTo(sx, sy, sx - sp.r * 2.1, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy - sp.r * 2.1);
        ctx.fill();
        ctx.restore();
      });

      // Giant stylized 2027 watermark behind headline
      const yearStr = values.yearBig || "2027";
      ctx.save();
      const yearSize = isLandscape ? 320 : isStory ? 310 : 380;
      ctx.font = `800 ${yearSize}px "Space Grotesk", "Manrope", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const yGrad = ctx.createLinearGradient(W * 0.2, H * 0.2, W * 0.8, H * 0.6);
      yGrad.addColorStop(0, isDark ? "rgba(34,197,94,0.16)" : "rgba(34,197,94,0.12)");
      yGrad.addColorStop(0.5, isDark ? "rgba(245,243,236,0.09)" : "rgba(9,11,13,0.06)");
      yGrad.addColorStop(1, isDark ? "rgba(255,152,0,0.16)" : "rgba(255,152,0,0.12)");
      ctx.fillStyle = yGrad;
      ctx.fillText(yearStr, W / 2, isLandscape ? H * 0.42 : H * 0.34);
      ctx.restore();

      // Outer subtle editorial frame
      drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 42);
      ctx.strokeStyle = isDark ? "rgba(255,255,255,0.08)" : "rgba(9,11,13,0.08)";
      ctx.lineWidth = 2;
      ctx.stroke();

      drawBrandHeader(isLandscape ? 105 : isStory ? 130 : 122);

      // Decorative dual accent bar
      const barY = isLandscape ? 205 : isStory ? 280 : 265;
      const barGrad = ctx.createLinearGradient(pad, barY, pad + 210, barY);
      barGrad.addColorStop(0, "#FF9800");
      barGrad.addColorStop(1, "#22C55E");
      ctx.fillStyle = barGrad;
      drawRoundedRect(ctx, pad, barY, 180, 10, 999);
      ctx.fill();

      // Main Title
      const titleSize = isLandscape ? 88 : isStory ? 84 : 104;
      const titleFont = `800 ${titleSize}px "Space Grotesk", "Manrope", sans-serif`;
      const titleLines = wrapText(ctx, values.title || "", W - pad * 2, titleFont);
      ctx.font = titleFont;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      let curY = barY + 38;
      titleLines.forEach((line, idx) => {
        ctx.fillStyle = idx === titleLines.length - 1 ? accentBright : textMain;
        if (!isDark && idx === titleLines.length - 1) ctx.fillStyle = accent;
        ctx.fillText(line, pad, curY);
        curY += titleSize * 1.12;
      });

      // Community message card
      curY += isLandscape ? 24 : 44;
      const cardH = isLandscape ? 220 : 320;
      const msgMaxW = W - pad * 2;
      drawRoundedRect(ctx, pad, curY, msgMaxW, cardH, 32);
      ctx.fillStyle = isDark ? "rgba(20, 23, 28, 0.88)" : "rgba(255, 255, 255, 0.92)";
      ctx.fill();
      ctx.strokeStyle = isDark ? "rgba(34, 197, 94, 0.30)" : "rgba(9, 11, 13, 0.10)";
      ctx.lineWidth = 2;
      ctx.stroke();

      const subFont = `500 ${isLandscape ? 30 : 36}px "Manrope", sans-serif`;
      const subLines = wrapText(ctx, values.subtitle || "", msgMaxW - 84, subFont);
      ctx.font = subFont;
      ctx.fillStyle = textMain;
      let sy = curY + 46;
      subLines.forEach((l) => {
        ctx.fillText(l, pad + 42, sy);
        sy += isLandscape ? 44 : 54;
      });

      // Promise strip inside card
      if (values.highlight) {
        const hlY = curY + cardH - 64;
        ctx.fillStyle = isDark ? "#FFB74D" : "#D97706";
        ctx.font = `700 ${isLandscape ? 23 : 26}px "JetBrains Mono", monospace`;
        ctx.fillText(`✦ ${values.highlight}`, pad + 42, hlY);
      }

      // Optional uploaded image OR elegant dual-ecosystem badges
      const midY = curY + cardH + (isLandscape ? 28 : 54);
      const bottomSafe = isStory ? 220 : 120;
      const qrSize = isLandscape ? 190 : 230;
      const bottomY = H - bottomSafe - qrSize;

      if (customVisual && bottomY - midY > 180) {
        drawVisualInBox(pad, midY, W - pad * 2, bottomY - midY - 24);
      } else if (!isLandscape) {
        // Two clean feature pills (CampusSphere + Sphera v3.0)
        const pillW = (W - pad * 2 - 26) / 2;
        const pillH = 148;
        if (midY + pillH < bottomY - 20) {
          drawRoundedRect(ctx, pad, midY, pillW, pillH, 26);
          ctx.fillStyle = surfaceColor;
          ctx.fill();
          ctx.strokeStyle = "rgba(255,152,0,0.45)";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = "#FF9800";
          ctx.font = '800 22px "JetBrains Mono", monospace';
          ctx.fillText("CAMPUSSPHERE", pad + 28, midY + 34);
          ctx.fillStyle = textMuted;
          ctx.font = '600 25px "Manrope", sans-serif';
          const cl = wrapText(ctx, "Ton campus, tes cours & tes Sphères de projets", pillW - 56, '600 25px "Manrope", sans-serif');
          cl.forEach((l, i) => ctx.fillText(l, pad + 28, midY + 74 + i * 32));

          const rx = pad + pillW + 26;
          drawRoundedRect(ctx, rx, midY, pillW, pillH, 26);
          ctx.fillStyle = surfaceColor;
          ctx.fill();
          ctx.strokeStyle = "rgba(34,197,94,0.45)";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = "#22C55E";
          ctx.font = '800 22px "JetBrains Mono", monospace';
          ctx.fillText("SPHERA v3.0", rx + 28, midY + 34);
          ctx.fillStyle = textMuted;
          ctx.font = '600 25px "Manrope", sans-serif';
          const sl = wrapText(ctx, "Radar d'Examen, Voix, Podcasts & Arena 60s", pillW - 56, '600 25px "Manrope", sans-serif');
          sl.forEach((l, i) => ctx.fillText(l, rx + 28, midY + 74 + i * 32));
        }
      }

      // Bottom CTA + QR + signature
      const ctaY = H - bottomSafe - (qrEnabled ? 175 : 135);
      drawCtaPill(values.cta || "sphera.campussphere.app", pad, ctaY, "left");
      if (values.footer) {
        ctx.fillStyle = textMuted;
        ctx.font = `600 ${isLandscape ? 22 : 24}px "Manrope", sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(values.footer, pad, ctaY + 102);
      }
      drawQrBox(W - pad - qrSize, H - bottomSafe - qrSize, qrSize, "REJOINDRE EN 1 SCAN");
      return;
    }

    // ─── SPECIAL LAYOUT 2: BANNER 16:9 TWO-COLUMN SPLIT ───
    if (isLandscape) {
      drawBrandHeader(98);
      const leftW = W * 0.48;
      let y = 200;

      const tFont = '800 72px "Space Grotesk", "Manrope", sans-serif';
      const tLines = wrapText(ctx, values.title || "", leftW, tFont);
      ctx.font = tFont;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      tLines.forEach((l, i) => {
        ctx.fillStyle = i >= tLines.length - 1 ? (isDark ? accentBright : accent) : textMain;
        ctx.fillText(l, pad, y);
        y += 84;
      });

      y += 24;
      const sFont = '500 29px "Manrope", sans-serif';
      const sLines = wrapText(ctx, values.subtitle || "", leftW, sFont);
      ctx.font = sFont;
      ctx.fillStyle = textMuted;
      sLines.forEach((l) => {
        ctx.fillText(l, pad, y);
        y += 42;
      });

      if (values.bullet1 || values.prize) {
        y += 24;
        ctx.fillStyle = isDark ? accentBright : accent;
        ctx.font = '700 24px "JetBrains Mono", monospace';
        ctx.fillText(values.prize || values.bullet1, pad, y);
        y += 46;
      }

      drawCtaPill(values.cta || "sphera.campussphere.app", pad, Math.max(y + 20, H - 185), "left");

      // Right column visual or sleek stylized mockup card
      const rightX = pad + leftW + 56;
      const rightW = W - rightX - pad;
      const rightY = 175;
      const rightH = H - 250;
      const drewCustom = drawVisualInBox(rightX, rightY, rightW, rightH);
      if (!drewCustom) {
        drawRoundedRect(ctx, rightX, rightY, rightW, rightH, 34);
        ctx.fillStyle = surfaceColor;
        ctx.fill();
        ctx.strokeStyle = `rgba(${accentRgb}, 0.4)`;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = isDark ? accentBright : accent;
        ctx.font = '700 22px "JetBrains Mono", monospace';
        ctx.textAlign = "left";
        ctx.fillText("MATIÈRE 360° · RADAR D'EXAMEN", rightX + 42, rightY + 52);
        ctx.fillStyle = textMain;
        ctx.font = '800 38px "Space Grotesk", "Manrope", sans-serif';
        ctx.fillText("Score de préparation : 89 %", rightX + 42, rightY + 102);

        const bars = [
          { label: "Fiches structurées", pct: 0.94 },
          { label: "Annales croisées (Radar)", pct: 0.89 },
          { label: "Quiz & Active Recall", pct: 0.82 },
          { label: "Podcasts audio hors-ligne", pct: 0.78 },
        ];
        bars.forEach((b, i) => {
          const by = rightY + 195 + i * 105;
          ctx.fillStyle = textMuted;
          ctx.font = '600 24px "Manrope", sans-serif';
          ctx.fillText(b.label, rightX + 42, by);
          drawRoundedRect(ctx, rightX + 42, by + 38, rightW - 84, 24, 999);
          ctx.fillStyle = isDark ? "rgba(255,255,255,0.08)" : "rgba(9,11,13,0.08)";
          ctx.fill();
          drawRoundedRect(ctx, rightX + 42, by + 38, (rightW - 84) * b.pct, 24, 999);
          ctx.fillStyle = accent;
          ctx.fill();
        });
      }
      if (qrEnabled && qrImg) {
        drawQrBox(W - pad - 175, H - 235, 165, values.qrLabel);
      }
      return;
    }

    // ─── GENERAL VERTICAL / SQUARE LAYOUT (FLYER, STORY, ARENA, AMBASSADOR) ───
    drawBrandHeader(isStory ? 145 : 115);

    let y = isStory ? 245 : 210;
    const tSize = isStory ? 76 : ratio === "1:1" ? 80 : 94;
    const tFont = `800 ${tSize}px "Space Grotesk", "Manrope", sans-serif`;
    const tLines = wrapText(ctx, values.title || "", W - pad * 2, tFont);
    ctx.font = tFont;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    tLines.forEach((line, idx) => {
      ctx.fillStyle = idx === tLines.length - 1 ? (isDark ? accentBright : accent) : textMain;
      ctx.fillText(line, pad, y);
      y += tSize * 1.12;
    });

    y += 26;
    const sFont = `500 ${isStory ? 31 : 35}px "Manrope", sans-serif`;
    const sLines = wrapText(ctx, values.subtitle || "", W - pad * 2, sFont);
    ctx.font = sFont;
    ctx.fillStyle = textMuted;
    sLines.forEach((l) => {
      ctx.fillText(l, pad, y);
      y += isStory ? 46 : 50;
    });

    // Center visual box (uploaded capture OR clean graphic card)
    const bottomReserve = isStory ? 360 : qrEnabled ? 350 : 240;
    const boxY = y + 34;
    const boxH = Math.max(240, H - bottomReserve - boxY);
    const drewCustom = drawVisualInBox(pad, boxY, W - pad * 2, boxH);

    if (!drewCustom) {
      drawRoundedRect(ctx, pad, boxY, W - pad * 2, boxH, 34);
      ctx.fillStyle = surfaceColor;
      ctx.fill();
      ctx.strokeStyle = `rgba(${accentRgb}, 0.35)`;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      const innerPad = 48;
      if (values.prize) {
        ctx.fillStyle = isDark ? accentBright : accent;
        ctx.font = '800 38px "Space Grotesk", "Manrope", sans-serif';
        const pl = wrapText(ctx, values.prize, W - pad * 2 - innerPad * 2, '800 38px "Space Grotesk", "Manrope", sans-serif');
        pl.forEach((l, i) => ctx.fillText(l, pad + innerPad, boxY + 56 + i * 48));

        if (values.dateInfo) {
          ctx.fillStyle = textMain;
          ctx.font = '700 28px "JetBrains Mono", monospace';
          ctx.fillText(values.dateInfo, pad + innerPad, boxY + 180);
        }
        // Stylized 60s bar
        drawRoundedRect(ctx, pad + innerPad, boxY + boxH - 110, W - pad * 2 - innerPad * 2, 46, 16);
        ctx.fillStyle = `rgba(${accentRgb}, 0.16)`;
        ctx.fill();
        ctx.fillStyle = isDark ? accentBright : accent;
        ctx.font = '800 24px "JetBrains Mono", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("60 SECONDS OF FAME • SURVIE 3 VIES • QR AMPHI", W / 2, boxY + boxH - 87);
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
      } else {
        const items = [
          values.bullet1 || "Matières 360° + Radar d'Examen",
          values.bullet2 || "Fiches, Quiz, Annales & Podcasts hors-ligne",
          "Importe une capture d'écran dans le panneau gauche pour l'afficher ici",
        ];
        items.forEach((txt, i) => {
          const ry = boxY + 54 + i * Math.min(130, (boxH - 80) / 3);
          drawRoundedRect(ctx, pad + 36, ry, W - pad * 2 - 72, 92, 22);
          ctx.fillStyle = isDark ? "rgba(255,255,255,0.04)" : "rgba(9,11,13,0.04)";
          ctx.fill();
          ctx.strokeStyle = borderColor;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = i === 2 ? textMuted : textMain;
          ctx.font = `${i === 2 ? 500 : 700} ${i === 2 ? 24 : 30}px "Space Grotesk", "Manrope", sans-serif`;
          ctx.textBaseline = "middle";
          ctx.fillText(i === 2 ? `💡 ${txt}` : `✓  ${txt}`, pad + 64, ry + 46);
        });
        ctx.textBaseline = "top";
      }
    }

    // Bottom zone (respect 15% free bottom sticker safe area for 9:16 stories!)
    const qrSize = ratio === "1:1" ? 210 : 235;
    const footerBottom = isStory ? H - 255 : H - 96;

    if (qrEnabled && qrImg) {
      drawQrBox(W - pad - qrSize, footerBottom - qrSize, qrSize, values.qrLabel || "SCANNE ICI");
      drawCtaPill(values.cta || "sphera.campussphere.app", pad, footerBottom - 160, "left");
      if (values.bullet1) {
        ctx.fillStyle = textMuted;
        ctx.font = '600 24px "Manrope", sans-serif';
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(values.bullet1, pad, footerBottom - 62);
      }
    } else {
      drawCtaPill(values.cta || "sphera.campussphere.app", W / 2, footerBottom - 95, "center");
      if (values.bullet1) {
        ctx.fillStyle = textMuted;
        ctx.font = '600 24px "Manrope", sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(values.bullet1, W / 2, footerBottom + 6);
      }
    }
  }, [template, brand, ratio, theme, qrEnabled, qrUrl, values, spheraLogo, csLogo, customVisual, qrImg]);

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL("image/png", 1.0);
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `affiche-${template.id}-${ratio.replace(":", "x")}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast({
        title: "Affiche PNG HD exportée",
        description: `affiche-${template.id}-${ratio.replace(":", "x")}.png (${RATIOS[ratio].w}×${RATIOS[ratio].h}px)`,
      });
    } catch {
      toast({
        title: "Export impossible",
        description: "Vérifie l'image importée et réessaie.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left Controls */}
      <div className="lg:col-span-5 xl:col-span-4 space-y-4 rounded-2xl border border-border bg-card p-4 max-h-[82vh] overflow-y-auto">
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            1. Modèle d'affiche
          </p>
          <div className="space-y-1.5">
            {POSTER_TEMPLATES.map((t) => {
              const active = t.id === template.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTemplate(t)}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition-all ${
                    active
                      ? "border-primary bg-primary/10"
                      : "border-border/70 bg-background/50 hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-foreground">{t.name}</span>
                    <Badge variant={active ? "default" : "secondary"} className="text-[10px] px-1.5 py-0">
                      {t.defaultRatio}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{t.meta}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">2. Marque</p>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: "dual", label: "CS×SP" },
                  { id: "sphera", label: "Sphera" },
                  { id: "campus", label: "Campus" },
                ] as const
              ).map((b) => (
                <Button
                  key={b.id}
                  type="button"
                  size="sm"
                  variant={brand === b.id ? "default" : "outline"}
                  className="h-8 px-1.5 text-[11px]"
                  onClick={() => setBrand(b.id)}
                >
                  {b.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">3. Fond</p>
            <div className="grid grid-cols-2 gap-1">
              <Button
                type="button"
                size="sm"
                variant={theme === "dark" ? "default" : "outline"}
                className="h-8 text-[11px]"
                onClick={() => setTheme("dark")}
              >
                Obsidienne
              </Button>
              <Button
                type="button"
                size="sm"
                variant={theme === "ivory" ? "default" : "outline"}
                className="h-8 text-[11px]"
                onClick={() => setTheme("ivory")}
              >
                Papier Ivoire
              </Button>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">4. Format PNG HD</p>
          <div className="grid grid-cols-4 gap-1.5">
            {(Object.keys(RATIOS) as PosterRatio[]).map((r) => (
              <Button
                key={r}
                type="button"
                size="sm"
                variant={ratio === r ? "default" : "outline"}
                className="h-auto flex-col py-1.5 px-1 text-[11px]"
                onClick={() => setRatio(r)}
              >
                <span className="font-bold">{RATIOS[r].label}</span>
                <span className="text-[9px] opacity-75">{RATIOS[r].hint}</span>
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 border-t border-border pt-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            5. Textes (zéro faute, temps réel)
          </p>
          {template.fields.map((f) => (
            <div key={f.key} className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">{f.label}</Label>
              <Input
                value={values[f.key] ?? ""}
                onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
                className="h-8 text-xs"
              />
            </div>
          ))}
        </div>

        <div className="space-y-2.5 border-t border-border pt-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <QrCode className="h-4 w-4 text-primary" />
              Vrai QR Code scannable
            </div>
            <Switch checked={qrEnabled} onCheckedChange={setQrEnabled} />
          </div>
          {qrEnabled && (
            <Input
              value={qrUrl}
              onChange={(e) => setQrUrl(e.target.value)}
              placeholder="https://sphera.campussphere.app/download?ref=..."
              className="h-8 font-mono text-[11px]"
            />
          )}
        </div>

        <div className="space-y-2 border-t border-border pt-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <ImageIcon className="h-4 w-4 text-primary" />
              Capture d'écran produit (optionnel)
            </div>
            {customVisual && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 text-[11px] text-destructive"
                onClick={() => {
                  setCustomVisual(null);
                  setCustomVisualName("");
                }}
              >
                <Trash className="h-3.5 w-3.5" />
                Retirer
              </Button>
            )}
          </div>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground hover:border-primary/50 hover:text-foreground">
            <UploadSimple className="h-4 w-4" />
            <span className="truncate">
              {customVisualName || "Importer une capture / mockup shots.so (PNG)"}
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleUploadVisual(e.target.files?.[0])}
            />
          </label>
        </div>

        <Button
          type="button"
          className="w-full gap-2 rounded-xl font-bold h-11"
          onClick={handleExportPng}
        >
          <DownloadSimple className="h-4 w-4" />
          Télécharger l'affiche PNG HD ({RATIOS[ratio].w}×{RATIOS[ratio].h})
        </Button>
      </div>

      {/* Right Preview Stage */}
      <div className="lg:col-span-7 xl:col-span-8 flex flex-col items-center justify-center rounded-2xl border border-border bg-zinc-950 p-5 min-h-[680px]">
        <div className="mb-3 flex items-center gap-2 text-xs text-zinc-400">
          <Sparkle className="h-3.5 w-3.5 text-emerald-400" />
          <span>
            Aperçu direct — {RATIOS[ratio].w}×{RATIOS[ratio].h}px • Logos officiels + QR Code réel
          </span>
        </div>
        <canvas
          ref={canvasRef}
          className="max-h-[72vh] max-w-full rounded-xl shadow-2xl ring-1 ring-white/10"
        />
      </div>
    </div>
  );
}
