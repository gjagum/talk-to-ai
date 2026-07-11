import { useState } from 'react';
import { Headphones } from 'lucide-react';
import TalkAgent from '../components/TalkAgent';
import PersonaEditor from '../components/PersonaEditor';
import KnowledgeManager from '../components/knowledge/KnowledgeManager';
import BookingManager from '../components/booking/BookingManager';
import { DEFAULT_PERSONA, DEFAULT_GREETING } from '../lib/personas';

/**
 * BookingsPage — the booking calendar + voice assistant.
 *
 * Ryan the AI receptionist can take calls and book appointments directly
 * into the schedule. The calendar + booking list sit below the agent.
 *
 * The persona prompt is owned by the DB (saved via PersonaEditor →
 * /api/agents/receptionist/persona); the browser only sends the caller
 * variables (name/email/phone) to the relay so they can be substituted into
 * the persona's {{name}}/{{email}}/{{phone}} placeholders server-side. This
 * keeps the saved persona authoritative — editing it always changes how the
 * next call behaves.
 */
export default function BookingsPage() {
  const [persona, setPersona] = useState(DEFAULT_PERSONA);
  const [caller, setCaller] = useState<{ name: string; email: string; phone: string }>({ name: '', email: '', phone: '' });

  return (
    <>
      <div className="glass-panel rounded-3xl p-6 w-full flex flex-col items-center text-center">
        <h2 className="text-lg font-bold text-slate-100 mb-1 flex items-center gap-2">
          <Headphones className="w-5 h-5 text-amber-400" />
          Booking Assistant (voice)
        </h2>
        <p className="text-slate-400 text-sm mb-4 max-w-md">
          Ryan answers calls, checks availability, and books discovery calls right into the calendar below.
        </p>

        <PersonaEditor
          agentName="receptionist"
          defaultPersona={DEFAULT_PERSONA}
          defaultGreeting={DEFAULT_GREETING}
          onPersonaChange={setPersona}
          onCallerContextChange={setCaller}
        />

        <div className="mt-4">
          <TalkAgent
            persona={persona}
            callerName={caller.name}
            callerEmail={caller.email}
            callerPhone={caller.phone}
          />
        </div>
      </div>

      <KnowledgeManager agentName="receptionist" />

      <BookingManager />
    </>
  );
}
