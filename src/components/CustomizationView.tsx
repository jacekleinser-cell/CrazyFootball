import React, { useState, useEffect, useRef } from 'react';
import { Team, TeamColors } from '../types';
import { audio } from '../utils/audio';
import { ArrowLeft, Palette, Sparkles, Check, RefreshCw } from 'lucide-react';

interface CustomizationViewProps {
  team: Team;
  onSaveTeam: (updatedTeam: Team) => void;
  onBack: () => void;
}

export const CustomizationView: React.FC<CustomizationViewProps> = ({
  team,
  onSaveTeam,
  onBack
}) => {
  const [name, setName] = useState(team.name);
  const [city, setCity] = useState(team.city);
  const [abbreviation, setAbbreviation] = useState(team.abbreviation);
  const [stadiumName, setStadiumName] = useState(team.stadiumName);
  const [stadiumType, setStadiumType] = useState<Team['stadiumType']>(team.stadiumType || 'CLASSIC_OUTDOOR');
  const [colors, setColors] = useState<TeamColors>({ ...team.colors });
  const [logoIcon, setLogoIcon] = useState(team.logoIcon || 'shield');
  const [savedNotice, setSavedNotice] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Render Live Uniform Preview Sprite
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2 + 10;

    // Field Turf circle backdrop
    ctx.fillStyle = '#1e3a24';
    ctx.beginPath();
    ctx.arc(cx, cy, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2d5a37';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Turf Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 42, 28, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Socks & Cleats
    ctx.fillStyle = colors.socks;
    ctx.fillRect(cx - 16, cy + 22, 10, 16);
    ctx.fillRect(cx + 6, cy + 22, 10, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 18, cy + 34, 13, 8);
    ctx.fillRect(cx + 5, cy + 34, 13, 8);

    // Pants
    ctx.fillStyle = colors.pants;
    ctx.fillRect(cx - 18, cy + 2, 14, 24);
    ctx.fillRect(cx + 4, cy + 2, 14, 24);

    // Jersey / Torso
    ctx.fillStyle = colors.jersey;
    ctx.fillRect(cx - 24, cy - 26, 48, 32);

    // Jersey Stripes & Accent
    ctx.fillStyle = colors.accent;
    ctx.fillRect(cx - 24, cy - 26, 48, 4);

    // Jersey Number
    ctx.fillStyle = colors.text;
    ctx.font = 'bold 18px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('99', cx, cy - 6);

    // Helmet
    ctx.fillStyle = colors.helmet;
    ctx.beginPath();
    ctx.arc(cx, cy - 36, 18, 0, Math.PI * 2);
    ctx.fill();

    // Face Mask
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + 4, cy - 38);
    ctx.lineTo(cx + 18, cy - 34);
    ctx.lineTo(cx + 12, cy - 26);
    ctx.stroke();

    // Football under arm
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.ellipse(cx - 20, cy - 10, 8, 14, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }, [colors]);

  const handleSave = () => {
    audio.playSelect();
    onSaveTeam({
      ...team,
      name,
      city,
      abbreviation: abbreviation.toUpperCase().slice(0, 3),
      stadiumName,
      stadiumType,
      colors,
      logoIcon
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 3000);
  };

  const PRESETS = [
    { label: 'Navy & Gold', p: '#0b1d3a', s: '#f59e0b', h: '#f59e0b', j: '#0b1d3a', pa: '#ffffff', so: '#0b1d3a' },
    { label: 'Crimson & Silver', p: '#991b1b', s: '#94a3b8', h: '#94a3b8', j: '#991b1b', pa: '#94a3b8', so: '#991b1b' },
    { label: 'Emerald & Gold', p: '#166534', s: '#eab308', h: '#eab308', j: '#166534', pa: '#eab308', so: '#166534' },
    { label: 'Royal & Orange', p: '#1d4ed8', s: '#ea580c', h: '#1d4ed8', j: '#1d4ed8', pa: '#ffffff', so: '#ea580c' },
    { label: 'Stealth Blackout', p: '#0f172a', s: '#cbd5e1', h: '#0f172a', j: '#0f172a', pa: '#0f172a', so: '#334155' }
  ];

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col gap-6 p-6 bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => { audio.playClick(); onBack(); }}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <Palette className="w-5 h-5 text-indigo-400" />
              <h1 className="text-2xl font-black font-athletic text-white">FRANCHISE &amp; UNIFORM STUDIO</h1>
            </div>
            <div className="text-xs text-slate-400">
              Customize franchise branding, uniform colors, and stadium identity
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold font-athletic">
              <Check className="w-3.5 h-3.5" />
              <span>Saved!</span>
            </span>
          )}
          <button
            onClick={handleSave}
            className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs font-athletic transition shadow-lg"
          >
            SAVE CUSTOMIZATION
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Live Sprite Canvas Preview */}
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center text-center">
          <div className="text-[10px] text-amber-400 font-pixel uppercase mb-3">LIVE UNIFORM PREVIEW</div>
          <canvas
            ref={previewCanvasRef}
            width={240}
            height={240}
            className="rounded-xl border border-slate-800 bg-slate-950"
          />

          <div className="mt-4 font-black text-xl font-athletic text-white">
            {city} {name}
          </div>
          <div className="text-xs text-slate-400">
            {stadiumName}
          </div>

          {/* Quick Presets */}
          <div className="w-full mt-6 pt-4 border-t border-slate-800">
            <div className="text-[10px] text-slate-400 font-pixel uppercase mb-2">QUICK COLOR PRESETS</div>
            <div className="flex flex-wrap gap-1.5 justify-center">
              {PRESETS.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    audio.playClick();
                    setColors({
                      primary: p.p,
                      secondary: p.s,
                      accent: p.s,
                      helmet: p.h,
                      jersey: p.j,
                      pants: p.pa,
                      socks: p.so,
                      text: '#ffffff'
                    });
                  }}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 font-medium"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Customization Inputs */}
        <div className="lg:col-span-2 p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col gap-5">
          {/* Text Fields */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-400">City / Region</label>
              <input
                type="text"
                value={city}
                onChange={e => setCity(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-bold text-white outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-400">Team Nickname</label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-bold text-white outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-400">Abbreviation (3 Letters)</label>
              <input
                type="text"
                maxLength={3}
                value={abbreviation}
                onChange={e => setAbbreviation(e.target.value.toUpperCase())}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-bold font-mono text-white outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-400">Stadium Name</label>
              <input
                type="text"
                value={stadiumName}
                onChange={e => setStadiumName(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-bold text-white outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-400">Stadium Architecture & Turf</label>
              <select
                value={stadiumType}
                onChange={e => setStadiumType(e.target.value as any)}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-bold text-white outline-none focus:border-amber-400"
              >
                <option value="CLASSIC_OUTDOOR">Classic Outdoor Stadium (Natural Turf)</option>
                <option value="MODERN_DOME">Modern Domed Arena (Indoor Turf)</option>
                <option value="SMALL_TOWN">Small-Town Gridiron (High School Bleachers)</option>
                <option value="CHAMPIONSHIP_COLISEUM">Championship Coliseum (Massive Double-Deck)</option>
                <option value="SNOW_COLISEUM">Snow Coliseum (Frozen Tundra & Snow Turf)</option>
              </select>
            </div>
          </div>

          {/* Color Selectors */}
          <div className="pt-3 border-t border-slate-800">
            <div className="text-[10px] text-amber-400 font-pixel uppercase mb-3">UNIFORM COLOR PALETTE</div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Helmet Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={colors.helmet}
                    onChange={e => setColors({ ...colors, helmet: e.target.value })}
                    className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                  />
                  <span className="font-mono text-xs text-slate-300 uppercase">{colors.helmet}</span>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">Jersey Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={colors.jersey}
                    onChange={e => setColors({ ...colors, jersey: e.target.value, primary: e.target.value })}
                    className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                  />
                  <span className="font-mono text-xs text-slate-300 uppercase">{colors.jersey}</span>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">Pants Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={colors.pants}
                    onChange={e => setColors({ ...colors, pants: e.target.value })}
                    className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                  />
                  <span className="font-mono text-xs text-slate-300 uppercase">{colors.pants}</span>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">Accent / Mask Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={colors.accent}
                    onChange={e => setColors({ ...colors, accent: e.target.value, secondary: e.target.value })}
                    className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                  />
                  <span className="font-mono text-xs text-slate-300 uppercase">{colors.accent}</span>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">Socks Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={colors.socks}
                    onChange={e => setColors({ ...colors, socks: e.target.value })}
                    className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                  />
                  <span className="font-mono text-xs text-slate-300 uppercase">{colors.socks}</span>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">Number / Font Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={colors.text}
                    onChange={e => setColors({ ...colors, text: e.target.value })}
                    className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                  />
                  <span className="font-mono text-xs text-slate-300 uppercase">{colors.text}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
