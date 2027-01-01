import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(cleanup);

// Missing from the test environment.
Element.prototype.scrollIntoView = () => undefined;
window.scrollTo = () => undefined;
