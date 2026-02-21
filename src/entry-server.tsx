// @refresh reload
import { StartServer, createHandler } from "@solidjs/start/server";
import type { JSX } from "solid-js";

interface DocumentProps {
  assets: JSX.Element;
  children: JSX.Element;
  scripts: JSX.Element;
}

const renderDocument = ({ assets, children, scripts }: DocumentProps): JSX.Element => (
    <html lang="ko">
      <head>
        <meta charset="utf-8" />
        <meta content="width=device-width, initial-scale=1" name="viewport" />
        {assets}
      </head>
      <body>
        <div id="app">{children}</div>
        {scripts}
      </body>
    </html>
  );

const renderServer = (): JSX.Element => <StartServer document={renderDocument} />;

export default createHandler(renderServer);
