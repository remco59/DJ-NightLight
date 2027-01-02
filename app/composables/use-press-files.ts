export function usePressFiles() {
  return useFetch<{ files: Array<{ name: string, size: number, version: number }> }>('/api/public/press', { key: 'press-files' })
}
