export class RequestCounter {
    static count = 0;

    public counter(): number {
        RequestCounter.count += 1;
        return RequestCounter.count;
    }
}
