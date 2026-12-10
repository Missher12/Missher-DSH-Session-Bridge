export const LIST_PARAMETERS = {
    type: 'object',
    properties: {
        include_subagents: { type: 'boolean', description: 'Include delegated subagent sessions. Defaults to false.' },
        limit: { type: 'number', description: 'Maximum sessions returned, 1-200. Defaults to 40.' },
    },
};
export const LIST_OUTPUT = {
    type: 'object',
    properties: {
        self: { type: 'string', description: 'This session\'s own id.' },
        cwd: { type: 'string', description: 'This session\'s working directory, when the Host records one.' },
        sessions: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    session_id: { type: 'string' },
                    title: { type: 'string' },
                    cwd: { type: 'string' },
                    live: { type: 'boolean', description: 'A live Agent currently holds this session.' },
                    running: { type: 'boolean', description: 'That Agent is inside a turn right now.' },
                    updated_at: { type: 'number', description: 'Last activity, epoch milliseconds.' },
                    origin: { type: 'string' },
                    parent_session_id: { type: 'string' },
                    self: { type: 'boolean' },
                },
            },
        },
        truncated: { type: 'boolean' },
    },
};
export const READ_PARAMETERS = {
    type: 'object',
    properties: {
        session_id: {
            type: 'string',
            description: 'The session to read: its exact id, its exact title, or a unique id prefix, as reported by session_list.',
        },
        max_turns: { type: 'number', description: 'Maximum retained conversation turns, newest kept. Defaults to 20, capped at 200.' },
    },
    required: ['session_id'],
};
export const READ_OUTPUT = {
    type: 'object',
    properties: {
        session_id: { type: 'string', description: 'The session id the reference resolved to.' },
        reference: { type: 'string', description: 'The exact reference supplied.' },
        title: { type: 'string' },
        cwd: { type: 'string' },
        live: { type: 'boolean' },
        running: { type: 'boolean' },
        total_turns: { type: 'number' },
        truncated: { type: 'boolean' },
        turns: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    role: { type: 'string', enum: ['user', 'assistant', 'context'] },
                    text: { type: 'string' },
                    source: { type: 'string', description: 'For user turns: the logged message source kind.' },
                },
            },
        },
    },
};
export const SEND_PARAMETERS = {
    type: 'object',
    properties: {
        session_id: {
            type: 'string',
            description: 'The receiving session: its exact id, its exact title, or a unique id prefix, as reported by session_list.',
        },
        message: { type: 'string', description: 'Exact text to deliver to that session.' },
        mode: {
            type: 'string',
            enum: ['steer', 'turn'],
            description: 'steer (default) delivers promptly at the receiver\'s nearest step boundary and starts a turn when the receiver is idle; turn always queues a distinct next turn.',
        },
    },
    required: ['session_id', 'message'],
};
export const SEND_OUTPUT = {
    type: 'object',
    properties: {
        session_id: { type: 'string', description: 'The session id the reference resolved to.' },
        reference: { type: 'string', description: 'The exact reference supplied.' },
        delivered: { type: 'boolean' },
        mode: { type: 'string', enum: ['steer', 'turn'] },
        woke: { type: 'boolean', description: 'The receiver was cold and had to be resumed first.' },
        running: { type: 'boolean' },
        reason: { type: 'string', description: 'Why delivery did not happen, when delivered is false.' },
    },
};
export const WAIT_PARAMETERS = {
    type: 'object',
    properties: {
        session_id: {
            type: 'string',
            description: 'The other session to observe: its exact id, exact title, or a unique id prefix.',
        },
        timeout_ms: { type: 'integer', description: 'Positive wait deadline in milliseconds. Defaults to the Host deadline.' },
    },
    required: ['session_id'],
};
export const WAIT_OUTPUT = {
    type: 'object',
    properties: {
        session_id: { type: 'string' },
        reason: { type: 'string', enum: ['idle', 'input-required', 'timeout'] },
    },
    required: ['session_id', 'reason'],
};
export const SCRATCH_PARAMETERS = {
    type: 'object',
    properties: {
        mode: {
            type: 'string',
            enum: ['session', 'directory'],
            description: 'session (default) creates a new session rooted in the scratch directory; directory only mints the directory for this session to work in.',
        },
        label: { type: 'string', description: 'Optional short label carried into the workspace title.' },
    },
};
export const SCRATCH_OUTPUT = {
    type: 'object',
    properties: {
        mode: { type: 'string', enum: ['session', 'directory'] },
        path: { type: 'string', description: 'Absolute scratch directory path.' },
        session_id: { type: 'string' },
        workspace_id: { type: 'string' },
        workspace_title: { type: 'string' },
        grouped: { type: 'boolean', description: 'The new session is registered under its own workspace.' },
    },
};
