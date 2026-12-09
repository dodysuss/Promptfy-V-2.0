import React, { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { cn } from '../lib/utils';

function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (m.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar.';
  if (m.includes('already registered')) return 'Este e-mail já tem conta. Faça login.';
  if (m.includes('password should be at least')) return 'A senha deve ter pelo menos 6 caracteres.';
  if (m.includes('rate limit')) return 'Muitas tentativas. Aguarde um pouco e tente de novo.';
  return message;
}

export function AuthScreen() {
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const isSignUp = mode === 'sign-up';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim() || password.length < 6) {
      setError('Informe o e-mail e uma senha com pelo menos 6 caracteres.');
      return;
    }

    setLoading(true);
    try {
      if (isSignUp) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { name: name.trim() || email.split('@')[0] },
            emailRedirectTo: window.location.origin,
          },
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setNotice('Conta criada! Enviamos um link de confirmação para o seu e-mail. Depois de confirmar, é só entrar.');
          setMode('sign-in');
          setPassword('');
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
      }
    } catch (err: any) {
      setError(translateAuthError(err?.message || 'Não foi possível continuar.'));
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full bg-[#f5f4ef] border border-[#bfc9bd]/60 rounded-xl py-2.5 px-3.5 text-sm text-[#1b1c19] focus:ring-2 focus:ring-[#0f612d]/30 focus:border-[#0f612d] focus:bg-white transition-all outline-none placeholder:text-[#707a6f]/70';

  return (
    <div className="min-h-screen bg-[#fcfbf6] flex items-center justify-center p-6 font-sans antialiased">
      <div className="w-full max-w-[400px] bg-white rounded-3xl border border-[#bfc9bd]/60 shadow-sm p-7 sm:p-8">
        <div className="flex flex-col items-center text-center gap-3 mb-7">
          <div className="w-12 h-12 rounded-2xl bg-[#0f612d] text-white flex items-center justify-center shadow-sm">
            <Sparkles size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-[#0f612d] tracking-tight">Promptify</h1>
            <p className="text-sm text-[#404940] mt-1">
              {isSignUp ? 'Crie sua conta para guardar seus prompts' : 'Entre para acessar sua biblioteca de prompts'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignUp && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-bold uppercase tracking-wider text-[#1b1c19] mb-1.5">Nome</label>
              <input id="auth-name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Como devemos te chamar?" autoComplete="name" />
            </div>
          )}
          <div>
            <label htmlFor="auth-email" className="block text-xs font-bold uppercase tracking-wider text-[#1b1c19] mb-1.5">E-mail</label>
            <input id="auth-email" type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" autoComplete="email" required />
          </div>
          <div>
            <label htmlFor="auth-password" className="block text-xs font-bold uppercase tracking-wider text-[#1b1c19] mb-1.5">Senha</label>
            <input id="auth-password" type="password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={isSignUp ? 'Mínimo de 6 caracteres' : '••••••••'} autoComplete={isSignUp ? 'new-password' : 'current-password'} required />
          </div>

          {notice && (
            <div className="rounded-xl border border-[#0f612d]/30 bg-[#a6f5b1]/30 px-3 py-2 text-sm text-[#005323]">{notice}</div>
          )}
          {error && (
            <div className="rounded-xl border border-[#ba1a1a]/30 bg-[#ffdad6]/60 px-3 py-2 text-sm text-[#93000a]">{error}</div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={cn(
              'w-full bg-[#0f612d] hover:bg-[#005323] text-white py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md active:scale-[0.98] cursor-pointer',
              loading && 'opacity-70 cursor-wait'
            )}
          >
            {loading && <Loader2 size={16} className="animate-spin" />}
            {loading ? 'Aguarde...' : isSignUp ? 'Criar conta' : 'Entrar'}
          </button>
        </form>

        <p className="text-center text-sm text-[#404940] mt-5">
          {isSignUp ? 'Já tem conta? ' : 'Novo por aqui? '}
          <button
            type="button"
            onClick={() => {
              setMode(isSignUp ? 'sign-in' : 'sign-up');
              setError(null);
            }}
            className="font-bold text-[#0f612d] hover:underline cursor-pointer"
          >
            {isSignUp ? 'Entrar' : 'Criar conta'}
          </button>
        </p>
      </div>
    </div>
  );
}
