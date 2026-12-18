import { configEnvCode } from './configEnv.code';
import { configEnvDev } from './configEnv.dev';
import { configEnvProd } from './configEnv.prod';

export default () => (
    process.env.NODE_ENV === 'code' ? configEnvCode :
        process.env.NODE_ENV === 'development' ? configEnvDev :
        process.env.NODE_ENV === 'production' ? configEnvProd :
        configEnvCode
);
