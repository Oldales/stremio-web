import React, { useEffect, useRef, useState } from 'react';
import CoreContext from './CoreContext';
import createTransport from './createTransport';
import Error from './Error';

const transport = createTransport();

let resolveCoreReady: ((core: CoreTransport) => void) | null = null;
if (typeof window !== 'undefined' && !window.__veraCoreReady) {
    window.__veraCoreReady = new Promise<CoreTransport>((resolve) => {
        resolveCoreReady = resolve;
    });
}

type Props = {
    appInfo: object,
    children: React.ReactNode,
};

const Core = (props: Props) => {
    const initialized = useRef(false);
    const [ready, setReady] = useState(false);
    const [error, setError] = useState<Error | null>();

    const stateListeners = useRef(new Set<CoreStateListener>());
    const eventListeners = useRef(new Set<CoreEventListener>());
    const errorListeners = useRef(new Set<CoreErrorListener>());

    const on = (name: CoreListenerType, listener: CoreListener) => {
        if (name === 'state') stateListeners.current.add(listener as CoreStateListener);
        if (name === 'event') eventListeners.current.add(listener as CoreEventListener);
        if (name === 'error') errorListeners.current.add(listener as CoreErrorListener);
    };

    const off = (name: CoreListenerType, listener: CoreListener) => {
        if (name === 'state') stateListeners.current.delete(listener as CoreStateListener);
        if (name === 'event') eventListeners.current.delete(listener as CoreEventListener);
        if (name === 'error') errorListeners.current.delete(listener as CoreErrorListener);
    };

    useEffect(() => {
        if (initialized.current) return;
        initialized.current = true;

        const onCoreEvent = ({ name, args }: NewStateEvent | CoreEventEvent) => {
            switch (name) {
                case 'NewState':
                    Array.from(stateListeners.current).forEach((listener) => listener(args));
                    break;

                case 'CoreEvent': {
                    switch (args.event) {
                        case 'Error': {
                            const { source, error } = args.args;
                            Array.from(errorListeners.current).forEach((listener) => listener(
                                source,
                                error,
                            ));
                            break;
                        }
                        default:
                            if (args.event === 'StorageRecovered' && typeof window !== 'undefined' && Array.isArray(args.args?.keys) && args.args.keys.length > 0) {
                                window.__veraStorageRecovered = args.args.keys.filter((k: unknown): k is string => typeof k === 'string');
                            }
                            Array.from(eventListeners.current).forEach((listener) => listener(
                                args.event,
                                args.args,
                            ));
                            break;
                    }
                    break;
                }

                default:
                    break;
            }
        };

        if (typeof window !== 'undefined' && typeof window.__veraOnCoreEvent !== 'function') {
            const veraListeners = new Set<(event: NewStateEvent | CoreEventEvent) => void>();
            const dispatchCoreEvent = (event: NewStateEvent | CoreEventEvent) => {
                onCoreEvent(event);
                Array.from(veraListeners).forEach((listener) => {
                    try {
                        listener(event);
                    } catch (err) {
                        console.warn('[Vera] core event listener', err);
                    }
                });
                if (event && event.name === 'CoreEvent' && event.args) {
                    const unwrapped = { event: event.args.event, args: event.args.args || null };
                    Array.from(window.__veraCoreEvents || []).forEach((listener) => {
                        try {
                            listener(unwrapped);
                        } catch (err) {
                            console.warn('[Vera] core event listener', err);
                        }
                    });
                }
            };
            window.__veraOnCoreEvent = (fn) => {
                if (typeof fn !== 'function') return () => undefined;
                veraListeners.add(fn);
                return () => {
                    veraListeners.delete(fn);
                };
            };
            window.onCoreEvent = dispatchCoreEvent;
        } else {
            window.onCoreEvent = onCoreEvent;
        }

        transport
            .init(props.appInfo)
            .then(() => {
                window.core = transport;
                if (resolveCoreReady) {
                    resolveCoreReady(transport);
                    resolveCoreReady = null;
                }
                if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
                    window.dispatchEvent(new CustomEvent('vera:core-ready', { detail: transport }));
                }
                setReady(true);
                setError(null);
            })
            .catch((e: Error) => {
                console.error('Failed to initialize core:', e);
                setReady(false);
                setError(e);
            });

        return () => {
            stateListeners.current = new Set();
            eventListeners.current = new Set();
            errorListeners.current = new Set();
        };
    }, []);

    return (
        <CoreContext.Provider value={{ transport, on, off }}>
            { error && !ready && <Error message={error.message} /> }
            { ready && !error && props.children }
        </CoreContext.Provider>
    );
};

export default Core;
