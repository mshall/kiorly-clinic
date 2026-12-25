FROM public.ecr.aws/lambda/nodejs:26

# pg_dump can dump any server up to its own major but never a NEWER one (a 16 client refuses a 17 or 18 server).
# The client major is therefore a build argument whose default is pinned in pg-versions.json (the packaging test
# infra/lambda/db-backup/pg-client.test.mjs fails if the default is lower than the highest server major in use).
# Amazon Linux 2023 ships postgresql15, 16, 17 and 18 (MEASURED 26 Dec 2026, microdnf repoquery in the base image).
ARG PG_CLIENT_MAJOR=18
RUN dnf install -y postgresql${PG_CLIENT_MAJOR} gzip && dnf clean all

WORKDIR ${LAMBDA_TASK_ROOT}
COPY package.json ./
RUN npm install --omit=dev
COPY index.mjs ./

CMD ["index.handler"]
