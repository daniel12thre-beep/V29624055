import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Wallet, 
  CheckCircle2, 
  Sparkles, 
  Send, 
  DollarSign, 
  Trophy, 
  RotateCcw, 
  User, 
  LogOut, 
  CircleHelp,
  ArrowRight
} from 'lucide-react';
import { PayPalScriptProvider, PayPalButtons } from "@paypal/react-paypal-js";
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut, 
  User as FirebaseUser 
} from 'firebase/auth';
import { 
  onSnapshot, 
  doc 
} from 'firebase/firestore';
import { auth, db } from './lib/firebase';
import { gameService, UserProfile, triviaData } from './services/gameService';
import confetti from 'canvas-confetti';

// Animal specific animation variants
const animalVariants = {
  elephant: {
    sitting: { y: [0, -5, 0], transition: { duration: 3, repeat: Infinity, ease: "easeInOut" } },
    dancing: {
      y: [0, -40, 0, -30, 0],
      rotate: [0, -10, 10, -10, 10, 0],
      scale: [1, 1.1, 0.9, 1.1, 1],
      transition: { duration: 1.5, repeat: Infinity, ease: "easeInOut" }
    }
  },
  lion: {
    sitting: { scale: [1, 1.02, 1], transition: { duration: 4, repeat: Infinity, ease: "easeInOut" } },
    dancing: {
      x: [-20, 20, -20, 20, 0],
      rotateY: [0, 180, 180, 0],
      transition: { duration: 1.2, repeat: Infinity, ease: "easeInOut" }
    }
  },
  monkey: {
    sitting: { rotate: [-1, 1, -1], transition: { duration: 2, repeat: Infinity, ease: "easeInOut" } },
    dancing: {
      y: [0, -60, 0],
      x: [0, 30, -30, 0],
      scaleY: [1, 0.8, 1.2, 1],
      transition: { duration: 0.8, repeat: Infinity, ease: "easeInOut" }
    }
  },
  custom: {
    sitting: { opacity: [0.9, 1, 0.9], transition: { duration: 3, repeat: Infinity } },
    dancing: {
      scale: [1, 1.1, 0.9, 1.1, 1],
      rotate: [0, 5, -5, 5, 0],
      transition: { duration: 1, repeat: Infinity }
    }
  }
};

export default function App() {
  // Auth & Profile
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  
  // UI Tabs & Views
  const [activeTab, setActiveTab] = useState<'send' | 'tasks' | 'dashboard'>('send');
  const [isDancing, setIsDancing] = useState(false);
  const [amount, setAmount] = useState<string>('1.00');
  const [paymentMethod, setPaymentMethod] = useState<'pago_movil' | 'paypal'>('pago_movil');
  const [showSuccess, setShowSuccess] = useState(false);
  
  // Animals
  const [selectedAnimal, setSelectedAnimal] = useState<string>('elephant');
  const [customImage, setCustomImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const animals = [
    { id: 'elephant', name: 'Elefante', icon: '🐘', url: 'https://images.unsplash.com/photo-1557050543-4d5f4e07ef46?auto=format&fit=crop&q=80&w=800' },
    { id: 'lion', name: 'León', icon: '🦁', url: 'https://images.unsplash.com/photo-1614027126273-05f322477c7c?auto=format&fit=crop&q=80&w=800' },
    { id: 'monkey', name: 'Mono', icon: '🐒', url: 'https://images.unsplash.com/photo-1540573133985-87b6da6d54a9?auto=format&fit=crop&q=80&w=800' },
  ];

  // Game States
  const [triviaStep, setTriviaStep] = useState<number | null>(null);
  const [triviaCategory, setTriviaCategory] = useState<string | null>(null);
  const [rouletteSpinning, setRouletteSpinning] = useState(false);
  const [rouletteResult, setRouletteResult] = useState<string | null>(null);
  const [couponCode, setCouponCode] = useState('');
  
  // Memory Game
  const [memoryCards, setMemoryCards] = useState<{ id: number, emoji: string, matched: boolean, flipped: boolean }[]>([]);
  const [flippedCards, setFlippedCards] = useState<number[]>([]);
  const [isMemoryActive, setIsMemoryActive] = useState(false);

  // Payment Data
  const [myPaymentData] = useState({
    pago_movil: { phone: "04226405828", id: "V-29624055", bank: "Banco de Venezuela (0102)" },
    paypalClientId: import.meta.env.VITE_PAYPAL_CLIENT_ID || "test"
  });

  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState<string>('5.00');
  const [withdrawMethod, setWithdrawMethod] = useState<'paypal' | 'bank'>('paypal');
  const [withdrawAccount, setWithdrawAccount] = useState('');

  // Effects
  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (u) {
        setLoading(true);
        // First check if profile exists, if not create it
        const initialProfile = await gameService.getUserProfile(u.uid);
        if (!initialProfile) {
          await gameService.createUserProfile(u.uid);
        }

        // Listen for real-time updates
        unsubscribeProfile = onSnapshot(doc(db, 'users', u.uid), (snapshot) => {
          if (snapshot.exists()) {
            setProfile(snapshot.data() as UserProfile);
          }
          setLoading(false);
        }, (error) => {
          console.error("Profile listen error:", error);
          setLoading(false);
        });
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  const login = async () => {
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (e) {
      console.error(e);
    }
  };

  const logout = () => signOut(auth);


  const handleManualPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { login(); return; }
    const min = paymentMethod === 'pago_movil' ? 10 : 0.20;
    const currentAmount = parseFloat(amount);
    if (currentAmount < min) {
      alert(`Monto mínimo: ${min} ${paymentMethod === 'pago_movil' ? 'BS' : 'USD'}`);
      return;
    }

    await gameService.recordPayment(user.uid, currentAmount, paymentMethod);
    triggerDance();
  };

  const triggerDance = () => {
    setIsDancing(true);
    setShowSuccess(true);
    confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
    setTimeout(() => { setShowSuccess(false); }, 6000);
    setTimeout(() => { setIsDancing(false); }, 10000); // Stop dance after 10s
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setCustomImage(url);
      setSelectedAnimal('custom');
    }
  };

  const startTrivia = (cat: string) => {
    setTriviaCategory(cat);
    setTriviaStep(0);
  };

  const handleTriviaAnswer = async (index: number) => {
    if (triviaStep === null) return;
    const categoryQs = triviaData.filter(q => q.category === triviaCategory);
    const currentQ = categoryQs[triviaStep];
    
    if (index === currentQ.correctIndex) {
      confetti({ particleCount: 50, spread: 60 });
      alert("¡Correcto!");
    } else {
      alert("Casi... la correcta era: " + currentQ.options[currentQ.correctIndex]);
    }

    if (triviaStep + 1 < categoryQs.length) {
      setTriviaStep(triviaStep + 1);
    } else {
      setTriviaStep(null);
      setTriviaCategory(null);
      alert("Trivia terminada. ¡Gracias por participar!");
    }
  };

  const spinRoulette = async () => {
    if (!user || rouletteSpinning || !profile) return;
    
    const isFree = profile.freeSpinsToday < 2;
    if (!isFree && profile.depositedBalance < 0.20) {
      alert("No tienes más giros gratis hoy. El costo por giro extra es $0.20");
      return;
    }

    setRouletteSpinning(true);
    setRouletteResult(null);

    if (!isFree) {
      await gameService.buySpin(user.uid, 0.20);
    }

    const turns = (profile.rouletteTurns || 0) + 1;
    
    setTimeout(async () => {
      let win = 0;
      if (turns % 100 === 0) {
        win = 0.1 + Math.random() * 0.1;
        setRouletteResult(`¡GANASTE $${win.toFixed(2)}!`);
        confetti({ particleCount: 200, colors: ['#f97316', '#fb923c'] });
        await gameService.winRoulette(user.uid, win, isFree);
      } else {
        setRouletteResult("Suerte para la próxima (Turno " + turns + ")");
        await gameService.incrementRouletteTurn(user.uid, isFree);
      }
      setRouletteSpinning(false);
    }, 2000);
  };

  const applyCoupon = () => {
    if (couponCode.toUpperCase() === 'DUMBO2026') {
      gameService.awardPoints(user!.uid, 500);
      alert("¡Cupón aplicado! +500 puntos");
      setCouponCode('');
    } else {
      alert("Cupón inválido");
    }
  };

  const startMemoryGame = () => {
    const emojis = ['🐘', '🦁', '🐒', '🦒', '🦓', '🦏'];
    const pairEmojis = [...emojis, ...emojis].sort(() => Math.random() - 0.5);
    setMemoryCards(pairEmojis.map((emoji, i) => ({ id: i, emoji, matched: false, flipped: false })));
    setFlippedCards([]);
    setIsMemoryActive(true);
  };

  const handleCardClick = (id: number) => {
    if (flippedCards.length === 2 || memoryCards[id].flipped || memoryCards[id].matched) return;
    
    const newCards = [...memoryCards];
    newCards[id].flipped = true;
    setMemoryCards(newCards);
    
    const newFlipped = [...flippedCards, id];
    setFlippedCards(newFlipped);

    if (newFlipped.length === 2) {
      const [first, second] = newFlipped;
      if (memoryCards[first].emoji === memoryCards[second].emoji) {
        newCards[first].matched = true;
        newCards[second].matched = true;
        setMemoryCards(newCards);
        setFlippedCards([]);
        if (newCards.every(c => c.matched)) {
           gameService.awardPoints(user!.uid, 100);
           alert("¡Ganaste! +100 puntos");
           setIsMemoryActive(false);
        }
      } else {
        setTimeout(() => {
          newCards[first].flipped = false;
          newCards[second].flipped = false;
          setMemoryCards(newCards);
          setFlippedCards([]);
        }, 1000);
      }
    }
  };

  const handleWithdrawal = async () => {
    if (!user || !profile) return;
    const amountToWithdraw = parseFloat(withdrawAmount);
    
    if (amountToWithdraw < 5) {
      alert("Monto mínimo de retiro es $5.00");
      return;
    }
    if (amountToWithdraw > profile.earnedBalance) {
      alert("No tienes suficiente saldo ganado.");
      return;
    }
    if (!withdrawAccount) {
      alert("Por favor ingresa los datos de tu cuenta.");
      return;
    }

    try {
      await gameService.requestWithdrawal(user.uid, amountToWithdraw);
      alert("Solicitud de retiro enviada con éxito. Se procesará en 24-48h.");
      setShowWithdrawModal(false);
      setWithdrawAccount('');
    } catch (e) {
      alert("Error al procesar el retiro.");
    }
  };

  if (!user || loading) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center p-6 font-sans">
        {loading ? (
          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Cargando Perfil...</p>
          </div>
        ) : (
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="max-w-md w-full bg-white p-10 rounded-[40px] shadow-2xl text-center border border-white">
            <div className="w-20 h-20 bg-orange-500 rounded-2xl flex items-center justify-center mx-auto mb-8 shadow-xl rotate-6">
              <Send className="w-10 h-10 text-white" />
            </div>
            <h1 className="text-4xl font-black text-gray-900 mb-4 tracking-tighter uppercase">Dumbo Pay</h1>
            <p className="text-gray-500 mb-8 font-medium italic">"Transfiere, juega y mira bailar al elefante. ¡Únete a la diversión!"</p>
            <button onClick={login} className="w-full bg-black text-white py-5 rounded-2xl font-black text-lg uppercase tracking-widest hover:scale-105 transition-transform flex items-center justify-center gap-3">
              <User className="w-6 h-6" /> Entrar con Google
            </button>
          </motion.div>
        )}
      </div>
    );
  }

  return (
    <PayPalScriptProvider options={{ "client-id": myPaymentData.paypalClientId, currency: "USD" }}>
      <div className="min-h-screen bg-white font-sans overflow-x-hidden flex flex-col">
        <nav className="px-6 md:px-12 py-6 flex justify-between items-center border-b border-gray-100 bg-white sticky top-0 z-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-orange-500 rounded-full flex items-center justify-center">
              <Send className="w-6 h-6 text-white" />
            </div>
            <span className="text-2xl font-black text-gray-900 tracking-tight uppercase">DUMBO PAY</span>
          </div>
          <div className="hidden md:flex gap-8 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">
            <button onClick={() => setActiveTab('send')} className={activeTab === 'send' ? 'text-orange-500' : 'hover:text-gray-600'}>Enviar</button>
            <button onClick={() => setActiveTab('tasks')} className={activeTab === 'tasks' ? 'text-orange-500' : 'hover:text-gray-600'}>Juegos</button>
            <button onClick={() => setActiveTab('dashboard')} className={activeTab === 'dashboard' ? 'text-orange-500' : 'hover:text-gray-600'}>Balance</button>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-[10px] font-black text-gray-400 uppercase leading-none">{user.displayName}</p>
              <p className="text-sm font-black text-orange-500">${profile?.earnedBalance.toFixed(2)}</p>
            </div>
            <button onClick={logout} className="text-gray-400 hover:text-red-500 transition-colors"><LogOut className="w-5 h-5" /></button>
          </div>
        </nav>

        <main className="flex-1 flex flex-col md:flex-row px-6 md:px-12 items-center gap-12 py-8">
          <div className="w-full md:w-1/2 flex flex-col justify-center items-center relative min-h-[400px]">
            <AnimatePresence>
              {isDancing && (
                <motion.div initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0 }} className="absolute top-0 flex gap-4 z-10">
                  <Sparkles className="text-orange-400 w-10 h-10 animate-bounce" />
                  <Sparkles className="text-orange-400 w-8 h-8 animate-pulse" />
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex gap-2 mb-6 overflow-x-auto pb-2 w-full justify-center scrollbar-hide">
              {animals.map((a) => (
                <button key={a.id} onClick={() => { setSelectedAnimal(a.id); setCustomImage(null); }} className={`flex items-center gap-2 px-4 py-2 rounded-full border transition-all whitespace-nowrap ${selectedAnimal === a.id && !customImage ? 'bg-orange-500 text-white border-orange-500 shadow-md' : 'bg-white text-gray-400 border-gray-100 hover:border-orange-200'}`}>
                  <span className="text-sm">{a.icon}</span>
                  <span className="text-[10px] font-black uppercase tracking-widest">{a.name}</span>
                </button>
              ))}
              <label className={`flex items-center gap-2 px-4 py-2 rounded-full border cursor-pointer transition-all ${customImage ? 'bg-orange-500 text-white border-orange-500 shadow-md' : 'bg-white text-gray-400 border-gray-100 hover:border-orange-200'}`}>
                <span className="text-[10px] font-black uppercase tracking-widest">Subir</span>
                <input type="file" className="hidden" accept="image/*" onChange={handleFileUpload} />
              </label>
            </div>

            <motion.div 
              variants={animalVariants[selectedAnimal as keyof typeof animalVariants] || animalVariants.elephant} 
              animate={isDancing ? "dancing" : "sitting"} 
              className="relative cursor-pointer group" 
              onClick={() => !isDancing && triggerDance()}
            >
              <div className="relative">
                <img src={customImage || animals.find(a => a.id === selectedAnimal)?.url || animals[0].url} alt="Avatar" className="w-[320px] h-[320px] md:w-[450px] md:h-[450px] rounded-[40px] object-cover shadow-2xl border-4 border-white grayscale-[0.1]" referrerPolicy="no-referrer" />
                <div className="absolute inset-0 rounded-[40px] ring-1 ring-inset ring-black/5"></div>
                {!isDancing && <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/30 rounded-[40px]"><p className="bg-orange-500 text-white px-8 py-3 rounded-full font-black uppercase tracking-widest shadow-xl transform scale-110">ANIMAR</p></div>}
              </div>
            </motion.div>

            <div className="mt-8 text-center"><p className="text-orange-500 font-black animate-bounce uppercase tracking-tighter text-xl">{isDancing ? "¡BAILANDO CON RITMO!" : "¡Haz un pago para verme bailar!"}</p></div>
          </div>

          <div className="w-full md:w-1/2 flex justify-center">
            <AnimatePresence mode="wait">
              {activeTab === 'send' && (
                <motion.div key="send" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} className="w-full max-w-[450px] bg-gray-50 p-8 md:p-10 rounded-[40px] shadow-2xl border border-white">
                  <h2 className="text-3xl font-black mb-2 text-gray-900 uppercase tracking-tighter">Transferir</h2>
                  <p className="text-gray-500 text-sm mb-8 font-medium italic">Suma puntos y saldo para jugar</p>
                  <form onSubmit={handleManualPayment}>
                    <div className="mb-6">
                      <label className="block text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] mb-2">Monto</label>
                      <div className="relative">
                        <input type="number" min={paymentMethod === 'pago_movil' ? 10 : 0.20} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full bg-white border-2 border-gray-200 rounded-2xl py-5 px-8 text-4xl font-black text-gray-900 focus:border-orange-500 outline-none transition-all" />
                        <span className="absolute right-8 top-1/2 -translate-y-1/2 text-gray-300 font-black text-xl uppercase">{paymentMethod === 'pago_movil' ? 'BS' : 'USD'}</span>
                      </div>
                    </div>
                    <div className="flex gap-2 mb-6 bg-gray-200/30 p-1.5 rounded-[22px]">
                      <button type="button" onClick={() => setPaymentMethod('pago_movil')} className={`flex-1 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all ${paymentMethod === 'pago_movil' ? 'bg-orange-500 text-white shadow-lg' : 'text-gray-400'}`}>Pago Móvil</button>
                      <button type="button" onClick={() => setPaymentMethod('paypal')} className={`flex-1 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all ${paymentMethod === 'paypal' ? 'bg-orange-500 text-white shadow-lg' : 'text-gray-400'}`}>PayPal</button>
                    </div>
                    <div className="bg-white border border-gray-100 rounded-2xl p-6 mb-8 shadow-sm">
                      <p className="text-[8px] font-black text-gray-400 uppercase tracking-widest mb-1">Destinatario</p>
                      {paymentMethod === 'pago_movil' ? (
                        <div className="space-y-1"><p className="text-sm font-black">{myPaymentData.pago_movil.bank}</p><p className="text-xs font-bold text-gray-500">{myPaymentData.pago_movil.phone} • {myPaymentData.pago_movil.id}</p></div>
                      ) : (
                        <p className="text-sm font-black">Transferencia Vía PayPal</p>
                      )}
                    </div>
                    {paymentMethod === 'pago_movil' ? (
                      <button type="submit" className="w-full bg-black text-white py-6 rounded-2xl font-black text-lg uppercase tracking-widest hover:scale-[1.02] transition-all shadow-2xl">Confirmar Pago</button>
                    ) : (
                      <PayPalButtons style={{ layout: 'vertical', shape: 'pill' }} createOrder={(d, a) => a.order.create({ intent: "CAPTURE", purchase_units: [{ amount: { currency_code: "USD", value: amount } }] })} onApprove={async (d, a) => { if (a.order) { await a.order.capture(); await gameService.recordPayment(user.uid, parseFloat(amount), 'paypal'); triggerDance(); } }} />
                    )}
                  </form>
                  {showSuccess && <div className="mt-6 p-4 bg-orange-50 border border-orange-100 rounded-2xl text-xs font-black uppercase text-orange-600 animate-pulse">¡Pago Registrado!</div>}
                </motion.div>
              )}

              {activeTab === 'tasks' && (
                <motion.div key="tasks" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} className="w-full max-w-[450px] bg-gray-50 p-8 rounded-[40px] shadow-2xl border border-white">
                  <h2 className="text-3xl font-black mb-6 text-gray-900 uppercase tracking-tighter">Mini Juegos</h2>
                  
                  {/* Coupon Section */}
                  <div className="mb-6 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">¿Tienes un cupón?</p>
                    <div className="flex gap-2">
                       <input 
                         type="text" 
                         value={couponCode} 
                         onChange={(e) => setCouponCode(e.target.value)} 
                         placeholder="CÓDIGO" 
                         className="flex-1 bg-gray-100 border-0 rounded-xl px-4 text-xs font-bold focus:ring-2 focus:ring-orange-500 outline-none"
                       />
                       <button onClick={applyCoupon} className="bg-orange-500 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase">Aplicar</button>
                    </div>
                  </div>

                  <div className="mb-8 overflow-y-auto max-h-[500px] scrollbar-hide pr-1">
                    {/* Memory Game */}
                    <div className="mb-8">
                       <h3 className="text-xs font-bold uppercase text-gray-400 tracking-widest mb-4 flex items-center gap-2">🧩 Memoria Animal</h3>
                       {!isMemoryActive ? (
                         <div className="bg-white p-6 rounded-2xl border border-gray-100 flex justify-between items-center">
                            <p className="text-xs text-gray-500">Encuentra los pares y gana puntos.</p>
                            <button onClick={startMemoryGame} className="bg-black text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase">Jugar</button>
                         </div>
                       ) : (
                         <div className="grid grid-cols-4 gap-2 bg-white p-4 rounded-2xl border border-orange-100">
                           {memoryCards.map((card, i) => (
                             <button key={i} onClick={() => handleCardClick(i)} className={`aspect-square rounded-xl flex items-center justify-center text-xl transition-all ${card.flipped || card.matched ? 'bg-orange-100 scale-100' : 'bg-gray-200 scale-95'}`}>
                               {(card.flipped || card.matched) ? card.emoji : '❓'}
                             </button>
                           ))}
                           <button onClick={() => setIsMemoryActive(false)} className="col-span-4 mt-4 text-[10px] font-bold text-gray-400 uppercase">Salir</button>
                         </div>
                       )}
                    </div>

                    <h3 className="text-xs font-bold uppercase text-gray-400 tracking-widest mb-4 flex items-center gap-2"><CircleHelp className="w-4 h-4" /> Trivia Cultura General</h3>
                    {triviaStep === null ? (
                      <div className="grid grid-cols-2 gap-3">
                        {Array.from(new Set(triviaData.map(q => q.category))).map(cat => (
                          <button key={cat} onClick={() => startTrivia(cat)} className="bg-white p-4 rounded-2xl border border-gray-100 text-left hover:border-orange-300 transition-all group"><p className="text-xs font-black text-gray-900 uppercase">{cat}</p><ArrowRight className="w-4 h-4 text-orange-500 mt-2 transform group-hover:translate-x-1 transition-transform" /></button>
                        ))}
                      </div>
                    ) : (
                      <div className="bg-white p-6 rounded-2xl border border-orange-100 shadow-sm">
                        <p className="text-orange-500 text-[10px] font-black uppercase mb-2">{triviaCategory}</p>
                        <p className="text-lg font-black text-gray-900 mb-6">{triviaData.filter(q => q.category === triviaCategory)[triviaStep].question}</p>
                        <div className="space-y-2">{triviaData.filter(q => q.category === triviaCategory)[triviaStep].options.map((opt, i) => (
                          <button key={i} onClick={() => handleTriviaAnswer(i)} className="w-full text-left p-4 rounded-xl bg-gray-50 hover:bg-orange-50 border border-transparent hover:border-orange-200 transition-all font-bold text-sm">{opt}</button>
                        ))}</div>
                      </div>
                    )}
                  </div>

                  <div className="pt-6 border-t border-gray-200">
                    <h3 className="text-xs font-bold uppercase text-gray-400 tracking-widest mb-4 flex items-center gap-2"><RotateCcw className="w-4 h-4" /> Ruleta de la Suerte</h3>
                    <div className="bg-white p-8 rounded-[30px] border border-gray-100 text-center relative overflow-hidden">
                      <div className={`w-32 h-32 border-8 border-orange-500 rounded-full mx-auto flex items-center justify-center mb-6 relative ${rouletteSpinning ? 'animate-spin' : ''}`}><div className="absolute -top-4 w-4 h-4 bg-black rotate-45"></div><Sparkles className="w-12 h-12 text-orange-500" /></div>
                      <p className="text-[10px] font-black text-gray-400 uppercase mb-1">Un ganador cada 100 turnos</p>
                      <p className="text-[9px] font-bold text-orange-500 uppercase mb-4">
                        Giros Gratis Hoy: {profile?.freeSpinsToday}/2
                      </p>
                      <button onClick={spinRoulette} disabled={rouletteSpinning} className="bg-orange-500 text-white px-8 py-3 rounded-full font-black uppercase tracking-widest hover:bg-orange-600 transition-all disabled:opacity-50">
                        {rouletteSpinning ? 'Girando...' : (profile && profile.freeSpinsToday < 2 ? 'Girar Gratis' : 'Comprar Giro ($0.20)')}
                      </button>
                      {rouletteResult && <motion.p initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="mt-4 font-black text-orange-600 uppercase text-xs">{rouletteResult}</motion.p>}
                    </div>
                  </div>
                </motion.div>
              )}

              {activeTab === 'dashboard' && (
                <motion.div key="dashboard" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} className="w-full max-w-[450px] bg-gray-50 p-8 rounded-[40px] shadow-2xl border border-white">
                  <h2 className="text-3xl font-black mb-8 text-gray-900 uppercase tracking-tighter">Mi Balance</h2>
                  <div className="grid grid-cols-2 gap-4 mb-8">
                    <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm"><p className="text-[10px] font-black text-gray-400 uppercase mb-1">Depositado</p><p className="text-2xl font-black text-gray-900">${profile?.depositedBalance.toFixed(2)}</p></div>
                    <div className="bg-orange-500 p-6 rounded-3xl shadow-xl shadow-orange-100"><p className="text-[10px] font-black text-white/60 uppercase mb-1">Ganado</p><p className="text-2xl font-black text-white">${profile?.earnedBalance.toFixed(2)}</p></div>
                  </div>
                  <div className="bg-white p-6 rounded-3xl border border-gray-100 mb-8 flex justify-between items-center"><div><p className="text-[10px] font-black text-gray-400 uppercase">Puntos Dumbo</p><p className="text-xl font-black text-gray-900">{profile?.points}</p></div><Trophy className="w-10 h-10 text-orange-400 opacity-20" /></div>
                  <div className="space-y-4 pt-4 border-t border-gray-200">
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-widest text-center mb-2">Retirar Fondos</p>
                    <div className="bg-white p-4 rounded-2xl text-center">
                      <p className="text-[10px] font-medium text-gray-500 mb-4 italic">Mínimo de retiro: $5.00 USD</p>
                      <button 
                        disabled={(profile?.earnedBalance || 0) < 5} 
                        onClick={() => setShowWithdrawModal(true)} 
                        className="w-full bg-black text-white py-4 rounded-xl font-black uppercase text-[10px] tracking-widest disabled:opacity-20 hover:scale-[1.02] transition-transform"
                      >
                        Solicitar Retiro
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </main>

        {/* Withdrawal Modal */}
        <AnimatePresence>
          {showWithdrawModal && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
              <motion.div 
                initial={{ opacity: 0 }} 
                animate={{ opacity: 1 }} 
                exit={{ opacity: 0 }} 
                onClick={() => setShowWithdrawModal(false)}
                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 20 }}
                className="w-full max-w-md bg-white rounded-[40px] p-10 relative z-10 shadow-2xl overflow-hidden"
              >
                <div className="flex justify-between items-center mb-8">
                  <h2 className="text-2xl font-black text-gray-900 uppercase tracking-tighter">Retirar Saldo</h2>
                  <button onClick={() => setShowWithdrawModal(false)} className="text-gray-400 hover:text-gray-600">✕</button>
                </div>

                <div className="space-y-6">
                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Monto a retirar ($)</label>
                    <input 
                      type="number" 
                      min="5" 
                      step="0.01"
                      value={withdrawAmount}
                      max={profile?.earnedBalance}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                      className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-4 px-6 text-2xl font-black focus:border-orange-500 outline-none transition-all"
                    />
                    <p className="mt-2 text-[10px] text-gray-400 font-bold">Máximo disponible: ${profile?.earnedBalance.toFixed(2)}</p>
                  </div>

                  <div className="flex gap-2 p-1 bg-gray-100 rounded-2xl">
                    <button 
                      onClick={() => setWithdrawMethod('paypal')}
                      className={`flex-1 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all ${withdrawMethod === 'paypal' ? 'bg-white text-orange-500 shadow-sm' : 'text-gray-400'}`}
                    >
                      PayPal
                    </button>
                    <button 
                      onClick={() => setWithdrawMethod('bank')}
                      className={`flex-1 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all ${withdrawMethod === 'bank' ? 'bg-white text-orange-500 shadow-sm' : 'text-gray-400'}`}
                    >
                      Banco
                    </button>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">
                      {withdrawMethod === 'paypal' ? 'Email de PayPal' : 'Datos Bancarios (Pago Móvil)'}
                    </label>
                    <textarea 
                      value={withdrawAccount}
                      onChange={(e) => setWithdrawAccount(e.target.value)}
                      placeholder={withdrawMethod === 'paypal' ? 'ejemplo@correo.com' : 'Banco • Cédula • Teléfono'}
                      className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-4 px-6 text-sm font-bold min-h-[100px] focus:border-orange-500 outline-none transition-all"
                    />
                  </div>

                  <button 
                    onClick={handleWithdrawal}
                    className="w-full bg-orange-500 text-white py-5 rounded-2xl font-black text-lg uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-orange-100"
                  >
                    Confirmar Retiro
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
        <footer className="px-12 py-8 text-center border-t border-gray-50"><p className="text-[10px] font-black text-gray-300 uppercase tracking-[0.4em]">Plataforma Certificada • Dumbo Pay v2.0 • 2026</p></footer>
      </div>
    </PayPalScriptProvider>
  );
}
