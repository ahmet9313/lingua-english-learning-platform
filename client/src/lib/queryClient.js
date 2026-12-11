import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Retry only what can succeed on a second try (network / 5xx), once.
      retry: (failures, error) => failures < 1 && (!error?.status || error.status >= 500),
    },
  },
});

/** Queries whose numbers depend on word statuses. */
export function invalidateVocab() {
  for (const key of ['dashboard', 'levels', 'words', 'saved']) queryClient.invalidateQueries({ queryKey: [key] });
}
