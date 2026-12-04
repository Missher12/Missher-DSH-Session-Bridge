export function registerBufferedRoute(scope, path, label, handle) {
    const connection = scope.get('connection');
    scope.effect(() => {
        let closing = false;
        const active = new Set();
        const unregister = connection.fetch.register({
            path, methods: ['GET', 'POST'], requestBody: 'buffered',
            fetch(request) {
                const response = handle(request, closing);
                if (closing)
                    return response;
                active.add(response);
                return response.finally(() => active.delete(response));
            },
        });
        return async () => {
            closing = true;
            try {
                await unregister();
            }
            finally {
                await Promise.allSettled(active);
            }
        };
    }, label);
}
export function jsonResponse(value, status = 200) {
    return Response.json(value, { status, headers: { 'cache-control': 'no-store' } });
}
export function jsonRequest(request, error) {
    if (request.headers.get('content-type')?.split(';', 1)[0]?.trim() !== 'application/json')
        throw new TypeError(error);
    return request.json();
}
