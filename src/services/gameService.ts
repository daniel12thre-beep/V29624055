import { 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  increment, 
  serverTimestamp, 
  collection, 
  addDoc, 
  query, 
  where, 
  getDocs,
  Timestamp 
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: any;
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface UserProfile {
  uid: string;
  depositedBalance: number;
  earnedBalance: number;
  points: number;
  rouletteTurns: number;
  freeSpinsToday: number;
  lastSpinDate: string | null;
  lastRouletteAt: any;
}

export const gameService = {
  async getUserProfile(uid: string): Promise<UserProfile | null> {
    const path = `users/${uid}`;
    let userDoc;
    try {
      userDoc = await getDoc(doc(db, 'users', uid));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return null;
    }

    if (userDoc.exists()) {
      const data = userDoc.data() as UserProfile;
      // Reset daily spins if date changed
      const today = new Date().toDateString();
      if (data.lastSpinDate !== today) {
        try {
          await updateDoc(doc(db, 'users', uid), {
            freeSpinsToday: 0,
            lastSpinDate: today,
            updatedAt: serverTimestamp(),
          });
          data.freeSpinsToday = 0;
          data.lastSpinDate = today;
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
      return data;
    }
    return null;
  },

  async createUserProfile(uid: string): Promise<UserProfile> {
    const path = `users/${uid}`;
    const initialData: UserProfile = {
      uid,
      depositedBalance: 0,
      earnedBalance: 0,
      points: 0,
      rouletteTurns: 0,
      freeSpinsToday: 0,
      lastSpinDate: new Date().toDateString(),
      lastRouletteAt: null,
    };
    try {
      await setDoc(doc(db, 'users', uid), {
        ...initialData,
        updatedAt: serverTimestamp(),
      });
      return initialData;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
      throw error;
    }
  },

  async recordPayment(uid: string, amount: number, method: string) {
    const path = `users/${uid}`;
    try {
      await updateDoc(doc(db, 'users', uid), {
        depositedBalance: increment(amount),
        points: increment(Math.floor(amount * 10)),
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'transactions'), {
        userId: uid,
        amount,
        type: 'deposit',
        status: 'completed',
        method,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async buySpin(uid: string, cost: number) {
    try {
      await updateDoc(doc(db, 'users', uid), {
        depositedBalance: increment(-cost),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  },

  async winRoulette(uid: string, winAmount: number, isFree: boolean) {
    const path = `users/${uid}`;
    try {
      const updates: any = {
        earnedBalance: increment(winAmount),
        rouletteTurns: increment(1),
        lastRouletteAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (isFree) updates.freeSpinsToday = increment(1);
      
      await updateDoc(doc(db, 'users', uid), updates);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async incrementRouletteTurn(uid: string, isFree: boolean) {
    const path = `users/${uid}`;
    try {
      const updates: any = {
        rouletteTurns: increment(1),
        updatedAt: serverTimestamp(),
      };
      if (isFree) updates.freeSpinsToday = increment(1);
      await updateDoc(doc(db, 'users', uid), updates);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async awardPoints(uid: string, points: number) {
    try {
      await updateDoc(doc(db, 'users', uid), {
        points: increment(points),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
       handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  },

  async requestWithdrawal(uid: string, amount: number) {
    const path = `transactions`;
    try {
      // Logic for minimum $5 should be validated in UI too
      await addDoc(collection(db, 'transactions'), {
        userId: uid,
        amount,
        type: 'withdrawal',
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      
      // Debit earned balance
      await updateDoc(doc(db, 'users', uid), {
        earnedBalance: increment(-amount),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
};

export const triviaData = [
  {
    category: "Animales",
    question: "¿Cuál es el animal terrestre más grande del mundo?",
    options: ["Elefante Africano", "Rinoceronte", "Jirafa", "Hipopótamo"],
    correctIndex: 0
  },
  {
    category: "Animales",
    question: "¿Qué animal es conocido como el 'Rey de la Selva'?",
    options: ["Tigre", "Gorila", "León", "Elefante"],
    correctIndex: 2
  },
  {
    category: "Geografía",
    question: "¿Cuál es el país más grande del mundo por territorio?",
    options: ["Canadá", "China", "Rusia", "Estados Unidos"],
    correctIndex: 2
  },
  {
    category: "Animales",
    question: "¿Cuál es el ave que no puede volar?",
    options: ["Águila", "Avestruz", "Loro", "Canario"],
    correctIndex: 1
  },
  {
    category: "Historia",
    question: "¿En qué año terminó la Segunda Guerra Mundial?",
    options: ["1939", "1942", "1945", "1950"],
    correctIndex: 2
  },
  {
    category: "Animales",
    question: "¿Cuál es el mamífero más rápido del mundo?",
    options: ["Guepardo", "León", "Caballo", "Lobo"],
    correctIndex: 0
  }
];
