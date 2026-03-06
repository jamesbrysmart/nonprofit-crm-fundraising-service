import { InlineAlert } from './InlineAlert';

type ErrorStateProps = {
  message: string;
};

export function ErrorState({ message }: ErrorStateProps): JSX.Element {
  return <InlineAlert tone="error" role="alert" message={message} />;
}
