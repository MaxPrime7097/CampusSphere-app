import { useState, useEffect, useCallback, useRef } from 'react';
import { getQuizSocketUrl, getToken, requestWsTicket } from '../services/spheraApi';

export interface QuizLiveParticipant {
  userId?: number;
  displayName: string;
  score: number;
}

export interface CurrentQuestionData {
  question: string;
  options: string[];
  questionIndex: number;
  totalQuestions: number;
  timeLimit: number;
  points?: number;
  startTime: number;
}

export interface AnswerResult {
  correct: boolean;
  correctIndex: number;
  pointsEarned: number;
}

export interface QuestionResults {
  correctIndex: number;
  leaderboard: QuizLiveParticipant[];
}

export function useQuizSocket(roomCode: string | null) {
  const [participants, setParticipants] = useState<QuizLiveParticipant[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<CurrentQuestionData | null>(null);
  const [answerResult, setAnswerResult] = useState<AnswerResult | null>(null);
  const [questionResults, setQuestionResults] = useState<QuestionResults | null>(null);
  const [leaderboard, setLeaderboard] = useState<QuizLiveParticipant[]>([]);
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');

  const [countdownActive, setCountdownActive] = useState(false);
  const [reconnectExhausted, setReconnectExhausted] = useState(false);

  const ws = useRef<WebSocket | null>(null);
  const reconnectCount = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxRetries = 3;

  const unmountedRef = useRef(false);

  const connect = useCallback(async () => {
    if (!roomCode || unmountedRef.current) return;

    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    if (ws.current) {
      ws.current.onopen = null;
      ws.current.onmessage = null;
      ws.current.onclose = null;
      ws.current.onerror = null;
      ws.current.close();
      ws.current = null;
    }

    setStatus('connecting');

    let ticket: string | null = null;
    if (getToken()) {
      try {
        ticket = await requestWsTicket();
      } catch {
        // Proceed without ticket (guest participant mode) if ticket request fails
      }
    }
    if (unmountedRef.current) return;

    const url = getQuizSocketUrl(roomCode, ticket);
    const socket = new WebSocket(url);
    ws.current = socket;

    socket.onopen = () => {
      if (unmountedRef.current || ws.current !== socket) return;
      setStatus('connected');
      setReconnectExhausted(false);
      reconnectCount.current = 0;
    };

    socket.onmessage = (event) => {
      if (unmountedRef.current) return;
      try {
        let data = JSON.parse(event.data);
        if (typeof data === 'string') {
          try {
            data = JSON.parse(data);
          } catch {
            // ignore
          }
        }
        if (!data || typeof data !== 'object') return;

        switch (data.type) {
          case 'connected':
            setStatus('connected');
            break;
          case 'participants_update':
            setParticipants(data.payload.participants || []);
            break;
          case 'countdown_started':
            setCountdownActive(true);
            break;
          case 'new_question':
            setCountdownActive(false);
            setCurrentQuestion(data.payload);
            setAnswerResult(null);
            setQuestionResults(null);
            break;
          case 'answer_result':
            setAnswerResult(data.payload);
            break;
          case 'question_results':
            setQuestionResults(data.payload);
            setLeaderboard(data.payload.leaderboard || []);
            break;
          case 'quiz_finished':
            setLeaderboard(data.payload.leaderboard || []);
            setCurrentQuestion(null);
            setStatus('connected'); // keeps it connected but we know it's finished by state in components
            break;
          case 'quiz_stopped':
            setCountdownActive(false);
            setCurrentQuestion(null);
            setAnswerResult(null);
            setQuestionResults(null);
            setLeaderboard([]);
            if (data.payload?.participants) {
              setParticipants(data.payload.participants);
            }
            break;
          case 'error':
            console.error('Quiz socket error:', data.payload.message);
            break;
        }
      } catch (err) {
        console.error('Error parsing WS message:', err);
      }
    };

    socket.onclose = () => {
      if (unmountedRef.current || ws.current !== socket) return;
      setStatus('disconnected');
      if (reconnectCount.current < maxRetries) {
        reconnectCount.current++;
        reconnectTimerRef.current = setTimeout(() => {
          reconnectTimerRef.current = null;
          if (!unmountedRef.current) {
            void connect();
          }
        }, Math.min(1000 * Math.pow(2, reconnectCount.current), 5000));
      } else {
        setReconnectExhausted(true);
      }
    };

    socket.onerror = (error) => {
      if (unmountedRef.current) return;
      console.error('WebSocket error:', error);
    };
  }, [roomCode]);

  const reconnect = useCallback(() => {
    if (unmountedRef.current || !roomCode) return;
    reconnectCount.current = 0;
    setReconnectExhausted(false);
    void connect();
  }, [roomCode, connect]);

  useEffect(() => {
    unmountedRef.current = false;
    if (roomCode) {
      reconnectCount.current = 0;
      setReconnectExhausted(false);
      void connect();
    }
    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (ws.current) {
        ws.current.onopen = null;
        ws.current.onmessage = null;
        ws.current.onclose = null;
        ws.current.onerror = null;
        ws.current.close();
        ws.current = null;
      }
    };
  }, [roomCode, connect]);

  const sendMessage = useCallback((type: string, payload: any = {}) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type, payload }));
    } else {
      console.error('WebSocket is not open');
    }
  }, []);

  const joinRoom = useCallback((displayName: string, userId?: number, role: 'host' | 'participant' = 'participant') => {
    sendMessage('join', { displayName, userId, role });
  }, [sendMessage]);

  const startCountdown = useCallback(() => {
    sendMessage('start_countdown');
  }, [sendMessage]);

  const startQuiz = useCallback(() => {
    sendMessage('start_quiz');
  }, [sendMessage]);

  const stopQuiz = useCallback(() => {
    sendMessage('stop_quiz');
  }, [sendMessage]);

  const submitAnswer = useCallback((questionIndex: number, selectedIndex: number, timeToAnswer: number) => {
    sendMessage('submit_answer', { questionIndex, selectedIndex, timeToAnswer });
  }, [sendMessage]);

  const nextQuestion = useCallback(() => {
    sendMessage('next_question');
  }, [sendMessage]);

  return {
    participants,
    setParticipants,
    currentQuestion,
    answerResult,
    questionResults,
    leaderboard,
    status,
    reconnectExhausted,
    countdownActive,
    reconnect,
    joinRoom,
    startCountdown,
    startQuiz,
    stopQuiz,
    submitAnswer,
    nextQuestion,
  };
}
