import React, { useState } from 'react';
import { getRandomPressQuestion, PressQuestion, PressChoice } from '../franchise/media';
import { audio } from '../utils/audio';
import { Mic, ThumbsUp, Users, ArrowRight } from 'lucide-react';

interface PressConferenceModalProps {
  isWin: boolean;
  isPlayoff?: boolean;
  isChampionship?: boolean;
  onChoiceSelected: (moraleDelta: number, fanDelta: number) => void;
  onFinish: () => void;
}

export const PressConferenceModal: React.FC<PressConferenceModalProps> = ({
  isWin,
  isPlayoff = false,
  isChampionship = false,
  onChoiceSelected,
  onFinish
}) => {
  const [question] = useState<PressQuestion>(() =>
    getRandomPressQuestion(isWin, isPlayoff, isChampionship)
  );

  const [selectedChoice, setSelectedChoice] = useState<PressChoice | null>(null);

  const handlePickChoice = (choice: PressChoice) => {
    if (selectedChoice) return;
    audio.playSelect();
    setSelectedChoice(choice);
    onChoiceSelected(choice.moraleDelta, choice.fanDelta);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 z-50">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl flex flex-col gap-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Mic className="w-5 h-5 text-amber-400" />
            <h2 className="text-xl font-black font-athletic text-white">POST-GAME PRESS CONFERENCE</h2>
          </div>
          <span className="text-[10px] text-amber-400 font-pixel uppercase">LIVE MEDIA</span>
        </div>

        {/* Reporter Question Box */}
        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <strong className="text-amber-400">{question.reporter}</strong>
            <span className="font-mono text-slate-500">{question.outlet}</span>
          </div>
          <p className="text-sm text-slate-200 font-medium italic">
            "{question.question}"
          </p>
        </div>

        {/* Choices */}
        <div className="space-y-2">
          {question.choices.map((choice, idx) => {
            const isPicked = selectedChoice === choice;
            return (
              <button
                key={idx}
                disabled={!!selectedChoice}
                onClick={() => handlePickChoice(choice)}
                className={`w-full p-4 rounded-xl border text-left transition flex flex-col gap-1.5 ${
                  isPicked
                    ? 'border-amber-400 bg-amber-500/20'
                    : selectedChoice
                    ? 'opacity-40 border-slate-800 bg-slate-950'
                    : 'border-slate-800 bg-slate-950 hover:border-slate-700 hover:bg-slate-900'
                }`}
              >
                <div className="text-xs font-bold text-white">{choice.text}</div>
                <div className="flex items-center gap-4 text-[11px] text-slate-400 font-mono">
                  <span>
                    Team Morale:{' '}
                    <strong className={choice.moraleDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {choice.moraleDelta >= 0 ? `+${choice.moraleDelta}` : choice.moraleDelta}
                    </strong>
                  </span>
                  <span>
                    Fan Approval:{' '}
                    <strong className={choice.fanDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {choice.fanDelta >= 0 ? `+${choice.fanDelta}` : choice.fanDelta}
                    </strong>
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Response Feedback */}
        {selectedChoice && (
          <div className="p-4 rounded-xl bg-slate-950 border border-emerald-500/30 text-xs text-emerald-300 font-medium">
            {selectedChoice.response}
          </div>
        )}

        {/* Finish Button */}
        {selectedChoice && (
          <button
            onClick={() => { audio.playClick(); onFinish(); }}
            className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm font-athletic tracking-wide flex items-center justify-center gap-2 shadow-lg transition"
          >
            <span>ADVANCE TO FRANCHISE HUB</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
