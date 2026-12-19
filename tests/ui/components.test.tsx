import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Pagination from '../../src/components/Pagination';
import MemberAvatar from '../../src/components/MemberAvatar';
import { ServiceBadge, StatusBadge } from '../../src/components/StatusBadge';
import { ConfirmProvider, useConfirm } from '../../src/components/ConfirmDialog';
import type { Meta } from '../../src/lib/types';

const meta: Meta = {
  total: 30,
  page: 1,
  per_page: 25,
  total_pages: 2,
  has_prev: false,
  has_next: true,
};

function ConfirmDemo() {
  const confirm = useConfirm();
  const [result, setResult] = useState('none');
  return (
    <>
      <button type="button" onClick={async () => setResult(String(await confirm('Delete this item?')))}>
        Ask
      </button>
      <span data-testid="result">{result}</span>
    </>
  );
}

describe('Pagination', () => {
  it('moves to the next page and marks the current page', async () => {
    const onPage = vi.fn();
    const user = userEvent.setup();
    render(<Pagination meta={meta} onPage={onPage} />);

    expect(screen.getByRole('button', { name: '1' }).closest('li')).toHaveClass('active');
    await user.click(screen.getByRole('button', { name: /Next/ }));
    expect(onPage).toHaveBeenCalledWith(2);
  });

  it('renders nothing when there is one page', () => {
    const { container } = render(
      <Pagination meta={{ ...meta, total_pages: 1, has_next: false }} onPage={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('MemberAvatar and badges', () => {
  it('shows initials when no photo exists', () => {
    render(<MemberAvatar name="monique" surname="gonzalez" />);
    expect(screen.getByText('MG')).toBeInTheDocument();
  });

  it('shows an image when a photo exists', () => {
    const { container } = render(<MemberAvatar photo="https://example.com/a.jpg" name="A" surname="B" />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://example.com/a.jpg');
  });

  it('renders status badges', () => {
    render(
      <>
        <StatusBadge status="Deceased" />
        <ServiceBadge status="Yes" />
        <ServiceBadge status={null} />
      </>,
    );
    expect(screen.getByText('Deceased')).toHaveClass('bg-dark');
    expect(screen.getByText('Yes')).toHaveClass('bg-success');
    expect(screen.getByText('Pending')).toHaveClass('bg-warning');
  });
});

describe('ConfirmDialog', () => {
  it('resolves true on confirm and false on cancel', async () => {
    const user = userEvent.setup();
    render(
      <ConfirmProvider>
        <ConfirmDemo />
      </ConfirmProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Ask' }));
    expect(screen.getByText('Delete this item?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.getByTestId('result')).toHaveTextContent('true');

    await user.click(screen.getByRole('button', { name: 'Ask' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByTestId('result')).toHaveTextContent('false');
  });
});
