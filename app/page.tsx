'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

const CORRECT_PIN = '2849';

export default function PinGate() {
  const router = useRouter();
  const [input, setInput] = useState('');
  const [shake, setShake] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (sessionStorage.getItem('wortha-auth') === 'true') {
      router.replace('/playbook');
    } else {
      setChecking(false);
    }
  }, [router]);

  const handleKey = (digit: string) => {
    if (input.length >= 4 || shake) return;
    const next = input + digit;
    setInput(next);
    if (next.length === 4) {
      if (next === CORRECT_PIN) {
        sessionStorage.setItem('wortha-auth', 'true');
        router.replace('/playbook');
      } else {
        setShake(true);
        setTimeout(() => { setInput(''); setShake(false); }, 600);
      }
    }
  };

  const handleDelete = () => {
    if (!shake) setInput((v) => v.slice(0, -1));
  };

  if (checking) return null;

  const keys = ['1','2','3','4','5','6','7','8','9','','0','⌫'];

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center px-6 select-none">
      <div className="w-full max-w-[280px]">
        <div className="text-center mb-12">
          <p className="text-[10px] font-mono tracking-[0.35em] uppercase text-zinc-600 mb-1">Wortha</p>
          <h1 className="text-3xl font-semibold text-white tracking-tight">Playbook</h1>
        </div>

        <div className="flex justify-center gap-5 mb-10">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`w-2.5 h-2.5 rounded-full transition-colors duration-150 ${
                shake ? 'bg-red-500' : i < input.length ? 'bg-amber-400' : 'bg-zinc-800'
              }`}
            />
          ))}
        </div>

        <div className="grid grid-cols-3 gap-3">
          {keys.map((key, idx) => (
            <button
              key={idx}
              onClick={() => key === '⌫' ? handleDelete() : key ? handleKey(key) : undefined}
              disabled={!key}
              className={`h-[60px] rounded-2xl text-xl font-medium transition-all duration-75 ${
                !key
                  ? 'invisible'
                  : key === '⌫'
                  ? 'bg-zinc-900 text-zinc-500 hover:bg-zinc-800 active:scale-95'
                  : 'bg-zinc-900 text-white hover:bg-zinc-800 active:scale-95 active:bg-zinc-700'
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
