import type { HostContext } from './dsh.ts';
/** Buffered, authenticated route carrier owned by the Host. */
export interface BridgeConnection {
    readonly fetch: {
        register(route: {
            readonly path: string;
            readonly methods: readonly ('GET' | 'POST')[];
            readonly requestBody: 'buffered';
            readonly fetch: (request: Request) => Promise<Response>;
        }): () => Promise<void>;
    };
}
export declare function registerBufferedRoute(scope: HostContext, path: string, label: string, handle: (request: Request, closing: boolean) => Promise<Response>): void;
export declare function jsonResponse(value: unknown, status?: number): Response;
export declare function jsonRequest(request: Request, error: string): Promise<unknown>;
