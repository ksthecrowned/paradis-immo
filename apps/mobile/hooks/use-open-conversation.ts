import { useFeedback } from '@/context/FeedbackContext';
import { ensureAuthenticated } from '@/lib/auth-guard';
import {
  openConversation,
  type ConversationContext,
} from '@/lib/conversations';
import { getErrorMessage } from '@/lib/feedback';
import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/** Ouvre (ou retrouve) la conversation d'un bien, d'un bail, d'une visite… */
export function useOpenConversation(): {
  opening: boolean;
  open: (
    contextType: ConversationContext,
    contextId: string,
    returnTo: string,
  ) => Promise<void>;
} {
  const { showFeedback } = useFeedback();
  const [opening, setOpening] = useState(false);
  const busy = useRef(false);

  const open = useCallback(
    async (
      contextType: ConversationContext,
      contextId: string,
      returnTo: string,
    ) => {
      if (busy.current) return;
      busy.current = true;
      setOpening(true);
      try {
        if (!(await ensureAuthenticated(router, returnTo))) return;
        const conversation = await openConversation(contextType, contextId);
        router.push(`/messages/${conversation.id}`);
      } catch (err) {
        showFeedback({
          type: 'error',
          title: 'Messages',
          message: getErrorMessage(err, 'Impossible d’ouvrir la conversation'),
        });
      } finally {
        busy.current = false;
        setOpening(false);
      }
    },
    [showFeedback],
  );

  return { opening, open };
}
