import React, {useMemo} from 'react';
import {z} from 'zod';
import type {ComponentType} from 'react';

export function defineComponent<S extends z.ZodType<Record<string,unknown>>>(schema:S, Body:ComponentType<z.output<S>>) {
  const parse=(props:unknown):z.output<S>=>schema.parse(props) as z.output<S>;
  const Component=(props:z.input<S>)=>{
    const resolved=useMemo(()=>parse(props),[props]);
    return <Body {...resolved}/>;
  };
  return {schema,parse,Component};
}
