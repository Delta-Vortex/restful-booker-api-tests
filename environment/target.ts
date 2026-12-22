const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** True for a server on this machine. Everything else may be shared with other people. */
export const isLocal = (url: string): boolean => LOCAL_HOSTS.includes(new URL(url).hostname);
