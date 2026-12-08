interface Window {
    core: CoreTransport | null | undefined,
    onCoreEvent: ((event: NewStateEvent | CoreEventEvent) => void) | null;
    __veraOnCoreEvent?: (fn: (event: NewStateEvent | CoreEventEvent) => void) => () => void;
    __veraCoreEvents?: Array<(event: { event: string, args: any }) => void>;
    __veraCoreReady?: Promise<CoreTransport>;
    __veraStorageRecovered?: string[] | null;
}

interface FocusOptions {
    focusVisible?: boolean,
}

interface Bridge {
    call(action: string[], args: any[]): Promise<any>,
}
