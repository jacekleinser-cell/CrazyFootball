export interface PressChoice {
  text: string;
  moraleDelta: number;
  fanDelta: number;
  response: string;
}

export interface PressQuestion {
  id: string;
  reporter: string;
  outlet: string;
  question: string;
  context: 'WIN' | 'LOSS' | 'BLOWOUT_WIN' | 'TOUGH_LOSS' | 'PLAYOFF_CLINCH' | 'CHAMPIONSHIP';
  choices: PressChoice[];
}

export const PRESS_QUESTIONS: PressQuestion[] = [
  {
    id: 'pq-win-1',
    reporter: 'Marcus Cole',
    outlet: 'CrazyFootball Daily',
    question: 'Coach, fantastic team victory out there today. What was the turning point in the second half?',
    context: 'WIN',
    choices: [
      {
        text: '"Our guys stayed resilient in the trenches and executed our game plan to perfection."',
        moraleDelta: +4,
        fanDelta: +3,
        response: 'The locker room feeds off your praise of their disciplined work ethic.'
      },
      {
        text: '"The coaching staff made the necessary tactical adjustments at halftime to exploit their weaknesses."',
        moraleDelta: 0,
        fanDelta: +4,
        response: 'Analysts note your tactical acumen on the post-game panel.'
      },
      {
        text: '"A win is a win, but we made too many sloppy errors that won\'t fly against elite contenders."',
        moraleDelta: -2,
        fanDelta: +2,
        response: 'Players take the critique seriously, knowing standard expectations are sky high.'
      }
    ]
  },
  {
    id: 'pq-loss-1',
    reporter: 'Sarah Jenkins',
    outlet: 'Sports Chronicle',
    question: 'Coach, that was a heartbreaking finish. Where did things unravel down the stretch?',
    context: 'LOSS',
    choices: [
      {
        text: '"That loss is on me. I didn\'t put our players in the best position to succeed in the fourth quarter."',
        moraleDelta: +5,
        fanDelta: +1,
        response: 'The players respect you taking full accountability for the tough loss.'
      },
      {
        text: '"We turned the football over in critical moments. You cannot give away possessions in this league."',
        moraleDelta: -4,
        fanDelta: +2,
        response: 'Tough love in the press room pushes the squad to focus on ball security.'
      },
      {
        text: '"We will learn from the tape, flush this game, and bounce back stronger next week."',
        moraleDelta: +2,
        fanDelta: +2,
        response: 'Fans appreciate the composed, forward-looking attitude.'
      }
    ]
  },
  {
    id: 'pq-blowout-1',
    reporter: 'Dave Vance',
    outlet: 'Prime Sports Network',
    question: 'You completely dominated every phase of the game today. Are the Crazy Bowl favorites in this room?',
    context: 'BLOWOUT_WIN',
    choices: [
      {
        text: '"We play one week at a time. The moment you start buying your own hype is when you get humbled."',
        moraleDelta: +3,
        fanDelta: +4,
        response: 'The team stays locked in and humble despite national media buzz.'
      },
      {
        text: '"When we click on all cylinders, there isn\'t a football team on Earth that can hang with us."',
        moraleDelta: +6,
        fanDelta: +5,
        response: 'The city erupts with excitement, and swagger in the facility reaches an all-time high!'
      },
      {
        text: '"Credit to our defense. Pitching a masterclass gave our offense all the momentum in the world."',
        moraleDelta: +4,
        fanDelta: +3,
        response: 'The defensive locker room celebrates the well-deserved spotlight.'
      }
    ]
  },
  {
    id: 'pq-champ-1',
    reporter: 'Rich Eisenberg',
    outlet: 'National Football Review',
    question: 'CHAMPIONS! You brought the Crazy Bowl Trophy home to your franchise! How does it feel to etch your name into history?',
    context: 'CHAMPIONSHIP',
    choices: [
      {
        text: '"This belongs to every player, every coach, and every fan who believed when nobody else did!"',
        moraleDelta: +15,
        fanDelta: +15,
        response: 'The championship parade will be talked about in this city for the next 50 years!'
      },
      {
        text: '"This is only the beginning. We didn\'t just come here to win one — we are building a true dynasty!"',
        moraleDelta: +12,
        fanDelta: +14,
        response: 'The front office prepares to defend the crown as expectations soar!'
      }
    ]
  }
];

export function getRandomPressQuestion(isWin: boolean, isPlayoff = false, isChampionship = false): PressQuestion {
  if (isChampionship && isWin) {
    return PRESS_QUESTIONS.find(q => q.context === 'CHAMPIONSHIP') || PRESS_QUESTIONS[0];
  }
  if (isWin) {
    const winQuestions = PRESS_QUESTIONS.filter(q => q.context === 'WIN' || q.context === 'BLOWOUT_WIN');
    return winQuestions[Math.floor(Math.random() * winQuestions.length)];
  } else {
    const lossQuestions = PRESS_QUESTIONS.filter(q => q.context === 'LOSS' || q.context === 'TOUGH_LOSS');
    return lossQuestions[Math.floor(Math.random() * lossQuestions.length)];
  }
}
