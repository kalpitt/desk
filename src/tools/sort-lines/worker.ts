import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { ORDERS, sortLines, type Order } from './sort.ts';

defineWorker(async (input, options) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const order = ORDERS.includes(options.order as Order) ? (options.order as Order) : 'az';
  const text = sortLines(input.text, { order, caseSensitive: options.caseSensitive === true, removeEmpty: options.removeEmpty === true });
  return { text, textName: 'sorted-lines.txt' };
});
