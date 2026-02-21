import "./app.css";
import { type JSX, Suspense } from "solid-js";
import { MetaProvider, Title } from "@solidjs/meta";
import { FileRoutes } from "@solidjs/start/router";
import { Router } from "@solidjs/router";

interface RouterRootProps {
  children: JSX.Element;
}

const AppRoot = (props: RouterRootProps): JSX.Element => (
    <MetaProvider>
      <Title>woonhee</Title>
      <Suspense>{props.children}</Suspense>
    </MetaProvider>
  );

export default function App(): JSX.Element {
  return (
    <Router root={AppRoot}>
      <FileRoutes />
    </Router>
  );
}
